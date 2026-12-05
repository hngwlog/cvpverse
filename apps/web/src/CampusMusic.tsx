import { useEffect, useRef } from 'react';
import trackUrl from './assets/music/nang-qua-san.m4a?url';

export function CampusMusic() {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    // Browsers may require a gesture after entering the game or restoring the tab.
    const syncPlayback = () => {
      if (document.hidden) {
        audio.pause();
      } else if (audio.paused && !audio.error) {
        void audio.play().catch(() => { /* Retry on the next player gesture. */ });
      }
    };

    document.addEventListener('click', syncPlayback);
    document.addEventListener('keydown', syncPlayback);
    document.addEventListener('visibilitychange', syncPlayback);
    syncPlayback();

    return () => {
      document.removeEventListener('click', syncPlayback);
      document.removeEventListener('keydown', syncPlayback);
      document.removeEventListener('visibilitychange', syncPlayback);
      audio.pause();
    };
  }, []);

  return <audio ref={audioRef} src={trackUrl} loop preload="none" />;
}

export function CampusMusicSetting({ enabled, onChange }: {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}) {
  return (
    <label className="setting">
      <span><strong>Nhạc nền</strong><small>Giai điệu nhẹ khi khám phá khuôn viên.</small></span>
      <input type="checkbox" role="switch" aria-label="Nhạc nền" checked={enabled} onChange={event => onChange(event.target.checked)} />
    </label>
  );
}
