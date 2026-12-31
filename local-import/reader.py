"""Read visible Chinese cooking captions from a local MP4, without audio or a cloud service."""
import base64
import json
import re
import sys
from difflib import SequenceMatcher

import cv2
from rapidocr_onnxruntime import RapidOCR


def captions(path):
    video = cv2.VideoCapture(path, cv2.CAP_FFMPEG)
    try:
        duration = video.get(cv2.CAP_PROP_FRAME_COUNT) / max(1, video.get(cv2.CAP_PROP_FPS))
        if not video.isOpened() or not 0 < duration <= 300:
            return {}
        ocr = RapidOCR(intra_op_num_threads=3, inter_op_num_threads=1, det_limit_side_len=960, det_limit_type='max')
        found = []
        cover = ''
        # Sample short clips more densely, and bound the time spent on longer videos.
        samples = 150
        interval = max(.8, duration / samples)
        for i in range(samples):
            second = i * interval + .45
            if second >= duration:
                break
            video.set(cv2.CAP_PROP_POS_MSEC, second * 1000)
            ok, frame = video.read()
            if not ok:
                continue
            h, w = frame.shape[:2]
            if not cover:
                side = min(h, w)
                x, y = (w - side) // 2, (h - side) // 2
                square = cv2.resize(frame[y:y+side, x:x+side], (440, 440), interpolation=cv2.INTER_AREA)
                ok, jpg = cv2.imencode('.jpg', square, [cv2.IMWRITE_JPEG_QUALITY, 88])
                if ok:
                    cover = base64.b64encode(jpg).decode('ascii')
            if max(h, w) > 1280:
                scale = 1280 / max(h, w)
                frame = cv2.resize(frame, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
            out, _ = ocr(frame, use_cls=False)
            # An extra high-contrast pass helps with white lettering on animated labels.
            if out and any(re.search('生抽|老抽|淀粉|酱|茶匙', row[1]) for row in out):
                mask = cv2.inRange(frame, (226,) * 3, (255,) * 3)
                more, _ = ocr(cv2.cvtColor(255 - mask, cv2.COLOR_GRAY2BGR), use_cls=False)
                out.extend(more or [])
            for box, text, score in out or []:
                y = (box[0][1] + box[2][1]) / (2 * frame.shape[0])
                text = re.sub(r'\s+', '', text)
                if score < .78 or len(text) < 2 or y < .06 or y > .94:
                    continue
                if any(text in old for old, _ in found[-12:]):
                    continue
                # Repeated frames often differ by one misread character.
                for j in range(len(found) - 1, max(-1, len(found) - 9), -1):
                    old, confidence = found[j]
                    if len(text) >= 5 and SequenceMatcher(None, old, text).ratio() >= .85:
                        if score > confidence:
                            found[j] = (text, score)
                        break
                else:
                    found.append((text, score))
        return {'captions': [line for line, _ in found], 'cover': cover}
    finally:
        video.release()


if __name__ == '__main__':
    print(json.dumps(captions(sys.argv[1])))
