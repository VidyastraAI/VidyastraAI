import os
import av
import wave

from video_processor.config import AUDIO_OUTPUT_DIR
from video_processor.utils import create_dir, get_filename_without_ext


def extract_audio(video_path, output_dir=AUDIO_OUTPUT_DIR):
    create_dir(output_dir)

    name = get_filename_without_ext(video_path)

    audio_path = os.path.join(
        output_dir,
        f"{name}.wav"
    )

    resampler = av.AudioResampler(
        format='s16',
        layout='mono',
        rate=16000
    )

    with av.open(video_path) as container:
        if not container.streams.audio:
            return None
        with wave.open(audio_path, 'wb') as wav_file:
            wav_file.setnchannels(1)
            wav_file.setsampwidth(2)
            wav_file.setframerate(16000)

            for frame in container.decode(container.streams.audio[0]):
                for rf in resampler.resample(frame):
                    wav_file.writeframes(rf.to_ndarray().tobytes())

            for rf in resampler.resample(None):
                wav_file.writeframes(rf.to_ndarray().tobytes())

    return audio_path
