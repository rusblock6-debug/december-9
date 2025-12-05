import { useMemo } from 'react';

import type { ProjectObject } from '../types/domain';

interface ObjectCardProps {
  object: ProjectObject;
  onOpen?: (objectId: string) => void;
  onRequestDeletion?: (objectId: string) => void;
}

// Extract number in parentheses from name, e.g., "Галерея конвейера №1 (10.2)" -> "10.2"
function extractParenthesesNumber(name: string): { cleanName: string; extractedNumber: string | null } {
  const match = name.match(/\s*\(([^)]+)\)\s*$/);
  if (match) {
    const cleanName = name.replace(/\s*\([^)]+\)\s*$/, '').trim();
    return { cleanName, extractedNumber: match[1] };
  }
  return { cleanName: name, extractedNumber: null };
}

export const ObjectCard = ({ object, onOpen }: ObjectCardProps) => {
  const dates = useMemo(() => {
    const formatter = new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    
    // Атрибуты с бэкенда приходят в snake_case
    const attrs = object.attributes || {};
    
    // Начало (Col E - Факт/Прогноз)
    const startDate = attrs.actual_start_date 
      ? formatter.format(new Date(attrs.actual_start_date as string))
      : '—';
    
    // Окончание (Col F - Факт/Прогноз)
    const endDate = object.actualEndDate 
      ? formatter.format(new Date(object.actualEndDate))
      : '—';
    
    // Начало по ЦП проекта (Col G - План/Цель)
    const contractStart = attrs.contract_start_date 
      ? formatter.format(new Date(attrs.contract_start_date as string))
      : '—';
    
    // Окончание по ЦП проекта (Col H - План/Цель)
    const contractEnd = object.contractEndDate 
      ? formatter.format(new Date(object.contractEndDate))
      : '—';

    // Определяем, есть ли задержка (отставание от графика)
    const isDelayed = object.leadLagDays !== null && object.leadLagDays !== undefined && object.leadLagDays > 0;

    return {
      startDate,
      endDate,
      contractStart,
      contractEnd,
      isDelayed,
    };
  }, [object.contractEndDate, object.actualEndDate, object.attributes, object.leadLagDays]);

  // Extract number from parentheses if no displayNumber is set
  const { cleanName, extractedNumber } = useMemo(() => 
    extractParenthesesNumber(object.name), [object.name]);
  
  // Use existing displayNumber, or extracted number from parentheses
  const displayNumber = object.displayNumber ?? extractedNumber;
  // Use clean name (without parentheses number) if we extracted a number
  const displayName = extractedNumber ? cleanName : object.name;
  
  const leadLagFormatted = formatLeadLag(object.leadLagDays);
  const showDelay = dates.isDelayed; // Показываем задержку только если она есть (leadLag > 0)

  return (
    <div className="object-card" onClick={() => onOpen?.(object.id)} style={{ cursor: 'pointer' }}>
      <div className="object-card__header">
        {displayNumber && (
          <span className="object-card__number">{displayNumber}</span>
        )}
        <h3 className="object-card__title">{displayName}</h3>
      </div>

      <div className="object-card__dates-v2">
        <div className="date-row-v2">
          <div className="date-cell">
            <span className="date-cell__label">Начало</span>
            <span className="date-cell__value">{dates.startDate}</span>
          </div>
          <div className="date-cell">
            <span className="date-cell__label">Окончание</span>
            <span className={`date-cell__value date-cell__value--bold ${dates.isDelayed ? 'date-cell__value--delayed' : ''}`}>
              {dates.endDate}
              {showDelay && <span className="date-line__delay"> {leadLagFormatted}</span>}
            </span>
          </div>
        </div>
        <div className="date-row-v2">
          <div className="date-cell">
            <span className="date-cell__label">Начало по ЦП проекта</span>
            <span className="date-cell__value">{dates.contractStart}</span>
          </div>
          <div className="date-cell">
            <span className="date-cell__label">Окончание по ЦП проекта</span>
            <span className="date-cell__value">{dates.contractEnd}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

function formatLeadLag(value?: number | null): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (value === 0) {
    return '';
  }
  const suffix = 'д.';
  if (value > 0) {
    return `+${value} ${suffix}`;
  }
  return `${value} ${suffix}`;
}
