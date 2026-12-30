import { useEffect, useState } from "react";

export function useMicLevels(active: boolean, bars = 20): number[] {
  const [levels, setLevels] = useState(() => Array.from({ length: bars }, () => 0.18));

  useEffect(() => {
    if (!active || !navigator.mediaDevices?.getUserMedia) return;
    let stopped = false;
    let frame = 0;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    void navigator.mediaDevices.getUserMedia({ audio: true }).then((next) => {
      if (stopped) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = next;
      context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 64;
      context.createMediaStreamSource(next).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (stopped) return;
        analyser.getByteFrequencyData(data);
        setLevels(Array.from({ length: bars }, (_, index) => Math.max(0.12, (data[index] || 0) / 255)));
        frame = requestAnimationFrame(tick);
      };
      tick();
    }).catch(() => undefined);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      void context?.close();
    };
  }, [active, bars]);

  return levels;
}

export function ListenCard({
  title,
  transcript,
  levels,
  cancelLabel,
  sendLabel,
  onCancel,
  onSend,
}: {
  title: string;
  transcript: string;
  levels: number[];
  cancelLabel: string;
  sendLabel: string;
  onCancel: () => void;
  onSend: () => void;
}) {
  return (
    <div className="listen-card" role="status">
      <button className="round-btn listen-cancel" type="button" onClick={onCancel} aria-label={cancelLabel}>×</button>
      <div className="listen-main">
        <strong>{title}</strong>
        <div className="listen-wave" aria-hidden="true">
          {levels.map((level, index) => (
            <span key={index} style={{ height: `${Math.round(8 + level * 32)}px` }} />
          ))}
        </div>
        {transcript && <p className="listen-transcript">{transcript}</p>}
      </div>
      <button className="round-btn send-in" type="button" onClick={onSend} aria-label={sendLabel}>↑</button>
    </div>
  );
}
