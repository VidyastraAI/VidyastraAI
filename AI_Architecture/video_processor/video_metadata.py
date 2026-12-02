# video_metadata.py

from math import isfinite

import cv2


def get_video_metadata(video_path):
    cap = cv2.VideoCapture(video_path)
    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        frames = cap.get(cv2.CAP_PROP_FRAME_COUNT)
        width = cap.get(cv2.CAP_PROP_FRAME_WIDTH)
        height = cap.get(cv2.CAP_PROP_FRAME_HEIGHT)
    finally:
        cap.release()

    # Unavailable frame rates and frame counts must not imply a real duration.
    fps = fps if isfinite(fps) and fps > 0 else 0.0
    duration = frames / fps if fps and isfinite(frames) and frames >= 0 else None
    return {
        "fps": fps,
        "duration_seconds": duration if duration is not None and isfinite(duration) else None,
        "width": width,
        "height": height,
    }
