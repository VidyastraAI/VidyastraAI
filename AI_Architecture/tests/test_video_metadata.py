import unittest
from unittest.mock import Mock, patch

from video_processor import video_metadata


class VideoMetadataTests(unittest.TestCase):
    def read_metadata(self, fps, frames):
        capture = Mock()
        capture.get.side_effect = [fps, frames, 1280.0, 720.0]
        with patch.object(video_metadata.cv2, "VideoCapture", return_value=capture):
            metadata = video_metadata.get_video_metadata("test-video.mp4")
        capture.release.assert_called_once_with()
        return metadata

    def test_invalid_frame_rate_has_no_duration(self):
        for fps in (0.0, -1.0, float("nan"), float("inf")):
            with self.subTest(fps=fps):
                self.assertEqual(self.read_metadata(fps, 300), {
                    "fps": 0.0, "duration_seconds": None, "width": 1280.0, "height": 720.0
                })

    def test_valid_metadata_keeps_its_duration(self):
        self.assertEqual(self.read_metadata(25, 250)["duration_seconds"], 10.0)

    def test_invalid_frame_count_has_no_duration(self):
        self.assertIsNone(self.read_metadata(25, -1)["duration_seconds"])

    def test_capture_is_released_if_metadata_read_fails(self):
        capture = Mock()
        capture.get.side_effect = RuntimeError("Capture read failed")
        with patch.object(video_metadata.cv2, "VideoCapture", return_value=capture):
            with self.assertRaisesRegex(RuntimeError, "Capture read failed"):
                video_metadata.get_video_metadata("test-video.mp4")
        capture.release.assert_called_once_with()
