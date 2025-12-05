import { useState, useEffect } from 'react';

interface CountdownPanelProps {
  targetDate: string;  // ISO date string (YYYY-MM-DD)
  label?: string;
}

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
}

function calculateTimeLeft(targetDate: string): TimeLeft | null {
  const target = new Date(targetDate);
  const now = new Date();
  const difference = target.getTime() - now.getTime();

  if (difference <= 0) {
    return null;
  }

  const days = Math.floor(difference / (1000 * 60 * 60 * 24));
  const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));

  return { days, hours, minutes };
}

function pluralize(n: number, forms: [string, string, string]): string {
  const absN = Math.abs(n) % 100;
  const n1 = absN % 10;
  if (absN > 10 && absN < 20) return forms[2];
  if (n1 > 1 && n1 < 5) return forms[1];
  if (n1 === 1) return forms[0];
  return forms[2];
}

export const CountdownPanel: React.FC<CountdownPanelProps> = ({ 
  targetDate, 
  label = 'До запуска' 
}) => {
  const [timeLeft, setTimeLeft] = useState<TimeLeft | null>(() => calculateTimeLeft(targetDate));

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft(calculateTimeLeft(targetDate));
    }, 60000); // Update every minute

    return () => clearInterval(timer);
  }, [targetDate]);

  if (!timeLeft) {
    return null;
  }

  const dayWord = pluralize(timeLeft.days, ['день', 'дня', 'дней']);
  const hourWord = pluralize(timeLeft.hours, ['час', 'часа', 'часов']);
  const minuteWord = pluralize(timeLeft.minutes, ['минута', 'минуты', 'минут']);

  return (
    <div className="countdown-panel">
      <div className="countdown-panel__label">{label}</div>
      <div className="countdown-panel__time">
        {timeLeft.days} {dayWord} {timeLeft.hours} {hourWord} {timeLeft.minutes} {minuteWord}
      </div>
    </div>
  );
};

