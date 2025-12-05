import { PieChart, Pie, Cell } from 'recharts';

interface RadialStatProps {
  label: string;
  value: number;
  total: number;
  color: string;
}

export const RadialStat = ({ label, value, total, color }: RadialStatProps) => {
  const percentage = total > 0 ? Math.round((value / total) * 100) : 0;
  const data = [
    { name: 'filled', value: value },
    { name: 'empty', value: Math.max(0, total - value) },
  ];

  const COLORS = [color, '#F2EBE5'];
  
  // Размеры для узкой панели
  const size = 130;
  const center = size / 2; 
  const thickness = 10;
  const outerRadius = 65; 
  const innerRadius = outerRadius - thickness; 
  const cornerRadius = thickness / 2;

  return (
    <div className="radial-stat">
      <div className="radial-stat__circle-wrapper">
        <PieChart width={size} height={size} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={innerRadius}
            outerRadius={outerRadius}
            startAngle={90}
            endAngle={-270}
            dataKey="value"
            strokeWidth={0}
            cornerRadius={cornerRadius}
            isAnimationActive={true}
            animationDuration={1500}
            animationEasing="ease-out"
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={COLORS[index]} />
            ))}
          </Pie>
        </PieChart>
        <div className="radial-stat__value">
          <div className="radial-stat__number">{value}</div>
          <div className="radial-stat__total">из {total}</div>
        </div>
      </div>
      <div className="radial-stat__label">{label}</div>
    </div>
  );
};

