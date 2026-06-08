export default function HistoryTable({ data }) {
  if (!data || data.length === 0) return null;

  return (
    <div className="table-card">
      <h3>📋 Recent Readings</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>AccelX</th>
              <th>AccelY</th>
              <th>AccelZ</th>
              <th>GyroX</th>
              <th>GyroY</th>
              <th>GyroZ</th>
            </tr>
          </thead>
          <tbody>
            {data.slice(-10).reverse().map((d, i) => (
              <tr key={i}>
                <td>{new Date(d.timestamp).toLocaleTimeString()}</td>
                <td>{d.accelX?.toFixed(2)}</td>
                <td>{d.accelY?.toFixed(2)}</td>
                <td>{d.accelZ?.toFixed(2)}</td>
                <td>{d.gyroX?.toFixed(2)}</td>
                <td>{d.gyroY?.toFixed(2)}</td>
                <td>{d.gyroZ?.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
