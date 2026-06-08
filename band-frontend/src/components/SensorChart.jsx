import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer
} from "recharts";

export default function SensorChart({ data }) {
  if (!data || data.length === 0) return <p className="no-data">No chart data yet</p>;

  const chartData = data.map((d, i) => ({
    time: new Date(d.timestamp).toLocaleTimeString(),
    accelX: parseFloat(d.accelX?.toFixed(2)),
    accelY: parseFloat(d.accelY?.toFixed(2)),
    accelZ: parseFloat(d.accelZ?.toFixed(2)),
    gyroX:  parseFloat(d.gyroX?.toFixed(2)),
  }));

  return (
    <div className="chart-card">
      <h3>📊 Sensor Data (Live)</h3>
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="time" tick={{ fontSize: 10 }} />
          <YAxis />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey="accelX" stroke="#8884d8" dot={false} />
          <Line type="monotone" dataKey="accelY" stroke="#82ca9d" dot={false} />
          <Line type="monotone" dataKey="accelZ" stroke="#ffc658" dot={false} />
          <Line type="monotone" dataKey="gyroX"  stroke="#ff7f7f" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
