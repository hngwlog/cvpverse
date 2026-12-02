import { HEALTH_PATH, isHealthResponse } from '@cvpverse/shared';
import { useEffect, useState } from 'react';

type ConnectionState = 'checking' | 'connected' | 'unavailable' | 'invalid';

const messages: Record<ConnectionState, string> = {
  checking: 'Đang kiểm tra kết nối máy chủ…',
  connected: 'Máy chủ đã kết nối.',
  unavailable: 'Chưa kết nối được máy chủ.',
  invalid: 'Máy chủ trả về dữ liệu không hợp lệ.',
};

export function App() {
  const [connection, setConnection] = useState<ConnectionState>('checking');

  useEffect(() => {
    const controller = new AbortController();
    async function checkHealth() {
      try {
        const response = await fetch(HEALTH_PATH, { signal: controller.signal });
        if (!response.ok) {
          if (!controller.signal.aborted) setConnection('unavailable');
          return;
        }
        let data: unknown;
        try {
          data = await response.json();
        } catch {
          if (!controller.signal.aborted) setConnection('invalid');
          return;
        }
        if (!controller.signal.aborted) setConnection(isHealthResponse(data) ? 'connected' : 'invalid');
      } catch {
        if (!controller.signal.aborted) setConnection('unavailable');
      }
    }
    void checkHealth();
    return () => controller.abort();
  }, []);

  return (
    <main className="shell">
      <section className="card" aria-labelledby="welcome-title">
        <p className="eyebrow">CVPverse · Dự án cộng đồng</p>
        <h1 id="welcome-title">Dù đi đâu, CVP vẫn là nhà.</h1>
        <p className="intro">Chào mừng bạn đến với CVPverse. Không gian này đang được xây dựng.</p>
        <div className="status" aria-label="Trạng thái ứng dụng">
          <p><span className="dot dot-ready" aria-hidden="true" />Giao diện đã sẵn sàng.</p>
          <p role="status"><span className={`dot ${connection === 'connected' ? 'dot-ready' : 'dot-wait'}`} aria-hidden="true" />{messages[connection]}</p>
        </div>
        <p className="note">CVPverse là dự án độc lập do cộng đồng thực hiện, không phải sản phẩm chính thức của nhà trường.</p>
      </section>
    </main>
  );
}
