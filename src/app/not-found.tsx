export default function GlobalNotFound() {
  return (
    <html lang="vi">
      <body style={{ background: '#070b1f', color: '#e8ecff', fontFamily: 'system-ui', display: 'grid', placeItems: 'center', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ fontSize: 48, margin: 0 }}>404</h1>
          <p>Không tìm thấy trang · Page not found</p>
          <a href="/vi" style={{ color: '#5ee7ff' }}>Wyskil</a>
        </div>
      </body>
    </html>
  );
}
