# extract_frames.py

import cv2
import os

from video_processor.config import (
    FRAME_OUTPUT_DIR,
    FRAME_INTERVAL_SECONDS
)

from video_processor.utils import (
    create_dir,
    get_filename_without_ext
)


def extract_frames(video_path, output_dir=FRAME_OUTPUT_DIR):

    video_name = get_filename_without_ext(video_path)

    save_dir = os.path.join(
        output_dir,
        video_name
    )

    if os.path.exists(save_dir):
        import shutil
        shutil.rmtree(save_dir)
    create_dir(save_dir)

    cap = cv2.VideoCapture(video_path)

    fps = cap.get(cv2.CAP_PROP_FPS)

    frame_interval = max(1, int(fps * FRAME_INTERVAL_SECONDS)) if fps > 0 else 1

    frame_count = 0
    saved_frames = []
    last_saved_frame = None

    while True:
        success, frame = cap.read()
        if not success:
            break

        if frame_count % frame_interval == 0:
            should_save = False
            if last_saved_frame is None:
                should_save = True
            else:
                # Compare frame with last_saved_frame
                gray1 = cv2.cvtColor(last_saved_frame, cv2.COLOR_BGR2GRAY)
                gray2 = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
                gray1 = cv2.resize(gray1, (64, 64))
                gray2 = cv2.resize(gray2, (64, 64))
                diff = cv2.absdiff(gray1, gray2)
                mean_diff = diff.mean() / 255.0
                # 5% change threshold to detect slide transition/new content
                if mean_diff > 0.05:
                    should_save = True

            if should_save:
                frame_path = os.path.join(
                    save_dir,
                    f"frame_{frame_count}.jpg"
                )
                cv2.imwrite(frame_path, frame)
                saved_frames.append(frame_path)
                last_saved_frame = frame.copy()

        frame_count += 1

    cap.release()

    return saved_frames
