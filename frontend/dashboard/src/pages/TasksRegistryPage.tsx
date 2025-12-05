import { useEffect, useState } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { fetchTaskRegistry } from '../services/api';
import { TaskRegistry, TaskRegistryItem } from '../types/domain';

type SortField = 'identifier' | 'name' | 'leadLagDays' | 'contractor';
type SortOrder = 'asc' | 'desc';

export const TasksRegistryPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const parentId = searchParams.get('parentId') || undefined;
  
  const [registry, setRegistry] = useState<TaskRegistry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortField>('identifier');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  useEffect(() => {
    loadRegistry(parentId);
  }, [parentId]);

  // Reset sort when navigating to a new parent
  useEffect(() => {
    setSortBy('identifier');
    setSortOrder('asc');
  }, [parentId]);

  const loadRegistry = async (pid?: string) => {
    try {
      setLoading(true);
      const data = await fetchTaskRegistry(pid);
      setRegistry(data);
    } catch (err: any) {
      setError(err.message || 'Ошибка загрузки реестра задач');
    } finally {
      setLoading(false);
    }
  };

  // Client-side sorting - instant, no API calls
  const getSortedItems = (items: TaskRegistryItem[]): TaskRegistryItem[] => {
    if (!items || items.length === 0) return items;
    
    const sorted = [...items].sort((a, b) => {
      let aVal: any;
      let bVal: any;
      
      switch (sortBy) {
        case 'identifier':
          aVal = a.identifier || '';
          bVal = b.identifier || '';
          break;
        case 'name':
          aVal = a.name || '';
          bVal = b.name || '';
          break;
        case 'leadLagDays':
          aVal = a.leadLagDays ?? (sortOrder === 'asc' ? Infinity : -Infinity);
          bVal = b.leadLagDays ?? (sortOrder === 'asc' ? Infinity : -Infinity);
          break;
        case 'contractor':
          aVal = a.contractor || '';
          bVal = b.contractor || '';
          break;
        default:
          aVal = a.identifier || '';
          bVal = b.identifier || '';
      }
      
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortOrder === 'asc' ? aVal.localeCompare(bVal, 'ru') : bVal.localeCompare(aVal, 'ru');
      }
      
      if (sortOrder === 'asc') {
        return aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
      }
      return aVal > bVal ? -1 : aVal < bVal ? 1 : 0;
    });
    
    return sorted;
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const SortIndicator = ({ field }: { field: SortField }) => {
    if (sortBy !== field) return <span className="sort-indicator sort-indicator--inactive">⇅</span>;
    return <span className="sort-indicator">{sortOrder === 'asc' ? '↑' : '↓'}</span>;
  };

  const handleObjectClick = (id: string) => {
    setSearchParams({ parentId: id });
  };

  const handleBackClick = () => {
    if (!registry || !registry.breadcrumbs || registry.breadcrumbs.length <= 1) {
      setSearchParams({}); // Go to root
      return;
    }
    // Go to parent of current
    const parent = registry.breadcrumbs[registry.breadcrumbs.length - 2];
    setSearchParams({ parentId: parent.id });
  };

  const formatItemTitle = (identifier: string | undefined, name: string) => {
    if (!identifier) return name;
    if (identifier.includes(name)) return identifier;
    return `${identifier} ${name}`;
  };

  if (loading) {
    return <div className="tasks-registry-page">Загрузка...</div>;
  }

  if (error) {
    return <div className="tasks-registry-page">Ошибка: {error}</div>;
  }

  if (!registry) {
    return <div className="tasks-registry-page">Нет данных</div>;
  }

  const { stats, items, viewType, breadcrumbs, parentObject } = registry;

  // If no tasks exist yet, show a message
  if (stats.total === 0 && !parentId) {
    return (
      <div className="tasks-registry-page">
        <h1>Реестр задач</h1>
        <div className="empty-state-card">
          <p>Реестр задач пуст</p>
          <p>Загрузите файл график.xlsx в разделе Админка → Реестр задач для импорта данных.</p>
        </div>
      </div>
    );
  }

  const currentCrumb = breadcrumbs && breadcrumbs.length > 0 ? breadcrumbs[breadcrumbs.length - 1] : null;
  const pageTitle = currentCrumb 
    ? formatItemTitle(currentCrumb.identifier, currentCrumb.name)
    : 'Реестр задач';

  const isTaskView = viewType === 'tasks';

  return (
    <div className="tasks-registry-page">
      <div className="breadcrumbs">
        <Link to="/tasks">Реестр задач</Link>
        {breadcrumbs && breadcrumbs.map((crumb) => (
          <span key={crumb.id}>
            <span className="separator"> &gt; </span>
            <Link to={`/tasks?parentId=${crumb.id}`}>
              {formatItemTitle(crumb.identifier, crumb.name)}
            </Link>
          </span>
        ))}
      </div>

      <h1 className="page-title">
        {parentId && (
          <button className="back-button" onClick={handleBackClick}>
            ←
          </button>
        )}
        {pageTitle}
      </h1>

      {isTaskView && parentObject && (
        <div className="object-status-panel">
          <div className={`status-badge status-badge--${parentObject.status}`}>
            <StatusIcon status={parentObject.status} size={24} />
            <span className="status-badge__text">{getStatusText(parentObject.status)}</span>
          </div>
          <div className="object-dates-grid">
            <div className="date-col">
              <div className="date-label">Начало</div>
              <div className="date-value">{formatDate(parentObject.actualStartDate)}</div>
            </div>
            <div className="date-col">
              <div className="date-label">Окончание</div>
              <div className="date-value">
                {formatDate(parentObject.actualEndDate)}
                {parentObject.leadLagDays !== null && parentObject.leadLagDays !== 0 && (
                  <span className={`lead-lag ${parentObject.leadLagDays > 0 ? 'lead-lag--positive' : 'lead-lag--negative'}`}>
                    {parentObject.leadLagDays > 0 ? '+' : ''}{parentObject.leadLagDays} д.
                  </span>
                )}
              </div>
            </div>
            <div className="date-col">
              <div className="date-label">Начало по ЦП проекта</div>
              <div className="date-value">{formatDate(parentObject.plannedStartDate)}</div>
            </div>
            <div className="date-col">
              <div className="date-label">Окончание по ЦП проекта</div>
              <div className="date-value">{formatDate(parentObject.plannedEndDate)}</div>
            </div>
          </div>
        </div>
      )}

      <div className="tasks-stats">
        <div className="stat-card">
          <div className="stat-card__label">Всего задач</div>
          <div className="stat-card__value">{formatNumber(stats.total)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card__label">Завершено</div>
          <div className="stat-card__value">{stats.completedPercentage}%</div>
        </div>
        <div className="stat-card stat-card--not-started">
          <div className="stat-card__icon">⊖</div>
          <div className="stat-card__label">Не начато</div>
          <div className="stat-card__value">{formatNumber(stats.notStarted)}</div>
        </div>
        <div className="stat-card stat-card--in-progress">
          <div className="stat-card__icon">◐</div>
          <div className="stat-card__label">В работе</div>
          <div className="stat-card__value">{formatNumber(stats.inProgress)}</div>
        </div>
        <div className="stat-card stat-card--delayed">
          <div className="stat-card__icon">⚠</div>
          <div className="stat-card__label">С отставанием</div>
          <div className="stat-card__value">
            {formatNumber(stats.deviation)}
          </div>
         
        </div>
        <div className="stat-card stat-card--completed">
          <div className="stat-card__icon">✓</div>
          <div className="stat-card__label">Завершено</div>
          <div className="stat-card__value">
            {formatNumber(stats.completed)}
          </div>
        </div>
      </div>

      {isTaskView && <h2 className="section-title">Подзадачи и операции</h2>}

      <div className="tasks-table-container">
        <table className="tasks-table">
          <thead>
            <tr>
              <th rowSpan={2} className="sortable-header" onClick={() => handleSort('identifier')}>
                Идентификатор <SortIndicator field="identifier" />
              </th>
              <th rowSpan={2} className="sortable-header" onClick={() => handleSort('name')}>
                {isTaskView ? 'Задача' : 'Объект/компонент/задача'} <SortIndicator field="name" />
              </th>
              <th colSpan={2}>План</th>
              <th colSpan={2}>Факт / прогноз</th>
              <th rowSpan={2} className="sortable-header" onClick={() => handleSort('leadLagDays')}>
                Откл., дн. <SortIndicator field="leadLagDays" />
              </th>
              <th rowSpan={2}>Статус</th>
              {isTaskView && (
                <th rowSpan={2} className="sortable-header" onClick={() => handleSort('contractor')}>
                  Ответственный <SortIndicator field="contractor" />
                </th>
              )}
              {!isTaskView && <th colSpan={5}>Подзадачи</th>}
            </tr>
            <tr className="tasks-table__subheader">
              <th>Начало</th>
              <th>Окончание</th>
              <th>Начало</th>
              <th>Окончание</th>
              {!isTaskView && (
                <>
                  <th>Всего</th>
                  <th>Не начато</th>
                  <th>В работе</th>
                  <th>С отставанием</th>
                  <th>Завершено</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {getSortedItems(items).map((item: TaskRegistryItem) => (
              isTaskView ? (
                <TaskTreeRow key={item.id} item={item} level={0} />
              ) : (
                <tr key={item.id} onClick={() => handleObjectClick(item.id)} className="clickable-row">
                  <td>{item.identifier}</td>
                  <td className="task-name-cell" style={{ textAlign: 'left' }}>{item.name?.trim()}</td>
                  <td>{formatDate(item.plannedStartDate)}</td>
                  <td>{formatDate(item.plannedEndDate)}</td>
                  <td>{formatDate(item.actualStartDate)}</td>
                  <td>{formatDate(item.actualEndDate)}</td>
                  <td className={getLeadLagClass(item.leadLagDays)}>
                    {formatLeadLag(item.leadLagDays)}
                  </td>
                  <td className="status-cell">
                    <StatusIcon status={item.status} isDeviation={item.isDeviation} />
                  </td>
                  {item.taskCounts && (
                    <>
                      <td className="subtask-count subtask-count--total">{formatNumber(item.taskCounts.total)}</td>
                      <td className="subtask-count">{formatNumber(item.taskCounts.notStarted)}</td>
                      <td className="subtask-count">{formatNumber(item.taskCounts.inProgress)}</td>
                      <td className="subtask-count subtask-count--delayed">
                        {formatNumber(item.taskCounts.deviation)}
                      </td>
                      <td className="subtask-count subtask-count--completed">
                        {formatNumber(item.taskCounts.completed)}
                      </td>
                    </>
                  )}
                </tr>
              )
            ))}
          </tbody>
        </table>
      </div>

      <style>{`
        .tasks-registry-page {
          padding: 24px;
          background: #FFFFFF;
          min-height: 100vh;
        }

        .page-title {
          font-size: 28px;
          font-weight: 700;
          color: #1F2937;
          margin: 0 0 24px 0;
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .section-title {
          font-size: 20px;
          font-weight: 600;
          color: #1F2937;
          margin: 32px 0 16px 0;
        }

        .back-button {
          background: none;
          border: none;
          font-size: 24px;
          cursor: pointer;
          color: #6B7280;
          padding: 0;
          display: flex;
          align-items: center;
          transition: color 0.2s;
        }

        .back-button:hover {
          color: #1F2937;
        }

        .breadcrumbs {
          margin-bottom: 12px;
          font-size: 14px;
          color: #6B7280;
        }

        .breadcrumbs a {
          color: #3B82F6;
          text-decoration: none;
        }

        .breadcrumbs a:hover {
          text-decoration: underline;
        }

        .breadcrumbs .separator {
          margin: 0 6px;
          color: #9CA3AF;
        }

        .object-status-panel {
          background: white;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
          padding: 20px;
          margin-bottom: 24px;
          display: flex;
          align-items: center;
          gap: 32px;
          box-shadow: 0 1px 2px rgba(0,0,0,0.05);
        }

        .status-badge {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px 24px;
          border-radius: 8px;
          border: 1px solid;
        }

        .status-badge--delayed {
          background: #FEF2F2;
          border-color: #FECACA;
          color: #EF4444;
        }

        .status-badge--completed {
          background: #ECFDF5;
          border-color: #A7F3D0;
          color: #10B981;
        }

        .status-badge--in_progress {
          background: #EFF6FF;
          border-color: #BFDBFE;
          color: #3B82F6;
        }

        .status-badge--watch {
          background: #F3F4F6;
          border-color: #E5E7EB;
          color: #6B7280;
        }

        .status-badge__text {
          font-size: 18px;
          font-weight: 600;
        }

        .object-dates-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 24px;
          flex: 1;
        }

        .date-col {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .date-label {
          font-size: 13px;
          color: #6B7280;
        }

        .date-value {
          font-size: 16px;
          font-weight: 600;
          color: #1F2937;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .lead-lag {
          font-size: 14px;
          font-weight: 600;
        }

        .lead-lag--positive { color: #EF4444; }
        .lead-lag--negative { color: #10B981; }

        .tasks-stats {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          gap: 16px;
          margin-bottom: 24px;
        }

        .stat-card {
          background: white;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
          padding: 16px;
          box-shadow: 0 1px 2px rgba(0,0,0,0.05);
          position: relative;
        }

        .stat-card__icon {
          position: absolute;
          top: 12px;
          right: 12px;
          font-size: 20px;
          opacity: 0.3;
        }

        .stat-card__label {
          font-size: 13px;
          color: #6B7280;
          margin-bottom: 8px;
          font-weight: 500;
        }

        .stat-card__value {
          font-size: 28px;
          font-weight: 700;
          color: #1F2937;
          display: flex;
          align-items: baseline;
          gap: 4px;
        }

        .stat-card__sublabel {
          font-size: 11px;
          color: #9CA3AF;
          margin-top: 2px;
        }

        .stat-card--not-started .stat-card__icon { color: #9CA3AF; }
        .stat-card--in-progress .stat-card__icon { color: #3B82F6; }
        .stat-card--delayed .stat-card__icon { color: #EF4444; }
        .stat-card--completed .stat-card__icon { color: #10B981; }

        .tasks-table-container {
          background: white;
          border-radius: 8px;
          box-shadow: 0 1px 3px rgba(0,0,0,0.1);
          overflow-x: auto;
          overflow-y: visible;
          border: 1px solid #E5E7EB;
        }

        .tasks-table {
          width: 100%;
          min-width: 800px;
          border-collapse: collapse;
          font-size: 13px;
        }

        .tasks-table th {
          background: #F9FAFB;
          padding: 12px;
          text-align: center;
          font-weight: 600;
          border-bottom: 2px solid #E5E7EB;
          border-right: 1px solid #E5E7EB;
          color: #374151;
          vertical-align: middle;
        }
        
        .tasks-table th:first-child,
        .tasks-table th:nth-child(2) {
          text-align: left;
        }

        .tasks-table th:last-child {
          border-right: none;
        }

        .tasks-table__subheader th {
          font-size: 12px;
          font-weight: 500;
          color: #6B7280;
          padding: 8px 12px;
          background: #F9FAFB;
        }

        .tasks-table td {
          padding: 12px;
          border-bottom: none;
          border-right: 1px solid #F3F4F6;
          vertical-align: middle;
          text-align: center;
        }
        
        .tasks-table tbody tr {
          border-bottom: 1px solid #E5E7EB;
        }
        
        .tasks-table td:first-child,
        .tasks-table td:nth-child(2) {
          text-align: left !important;
        }

        .tasks-table td:last-child {
          border-right: none;
        }

        .tasks-table tbody tr:hover {
          background: #F9FAFB;
        }

        .clickable-row {
          cursor: pointer;
        }

        .task-name-cell {
          font-weight: 500;
          color: #1F2937;
          text-align: left !important;
        }
        
        .tasks-table td.task-name-cell {
          text-align: left !important;
        }

        .status-cell {
          /* centered by default */
        }

        .subtask-count {
          font-family: 'SF Mono', 'Monaco', 'Consolas', monospace;
          font-size: 13px;
          color: #4B5563;
        }

        .subtask-count--total {
          font-weight: 700;
          color: #1F2937;
        }

        .subtask-count--delayed {
          color: #EF4444;
        }

        .subtask-count--completed {
          color: #10B981;
        }

        .lead-lag-positive { 
          color: #EF4444; 
          font-weight: 600;
        }
        
        .lead-lag-negative { 
          color: #10B981; 
          font-weight: 600;
        }

        .tree-toggle {
          display: inline-block;
          width: 16px;
          text-align: center;
          cursor: pointer;
          user-select: none;
          margin-right: 8px;
          color: #6B7280;
          font-size: 10px;
          vertical-align: middle;
        }
        
        .tree-toggle:empty {
          display: none !important;
          margin-right: 0 !important;
        }
        
        .task-name-cell,
        .task-name-cell * {
          text-align: left !important;
        }
        
        .task-name-cell .tree-toggle {
          text-align: center !important;
        }

        .empty-state-card {
          background: white;
          border-radius: 8px;
          padding: 40px;
          text-align: center;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        
        .empty-state-card p:first-child {
          font-size: 18px;
          font-weight: 600;
          margin-bottom: 10px;
        }

        /* Адаптивные стили для уменьшения отступов на узких экранах */
        @media (max-width: 1400px) {
          .tasks-table th {
            padding: 10px 8px;
          }
          
          .tasks-table td {
            padding: 10px 8px;
          }
          
          .tasks-table__subheader th {
            padding: 6px 8px;
          }
        }

        @media (max-width: 1200px) {
          .tasks-table th {
            padding: 8px 6px;
            font-size: 12px;
          }
          
          .tasks-table td {
            padding: 8px 6px;
            font-size: 12px;
          }
          
          .tasks-table__subheader th {
            padding: 5px 6px;
            font-size: 11px;
          }
        }

        @media (max-width: 1000px) {
          .tasks-table th {
            padding: 6px 4px;
            font-size: 11px;
          }
          
          .tasks-table td {
            padding: 6px 4px;
            font-size: 11px;
          }
          
          .tasks-table__subheader th {
            padding: 4px 4px;
            font-size: 10px;
          }
          
          .tasks-table {
            min-width: 700px;
          }
        }

        @media (max-width: 800px) {
          .tasks-table {
            min-width: 600px;
          }
        }
        
        .empty-state-card p:last-child {
          color: #666;
        }

        .sortable-header {
          cursor: pointer;
          user-select: none;
          transition: background 0.15s;
        }

        .sortable-header:hover {
          background: #EEF2FF !important;
        }

        .sort-indicator {
          display: inline-block;
          margin-left: 4px;
          font-size: 12px;
          color: #3B82F6;
          vertical-align: middle;
        }

        .sort-indicator--inactive {
          opacity: 0.3;
          color: #6B7280;
        }
      `}</style>
    </div>
  );
};

const TaskTreeRow = ({ item, level }: { item: TaskRegistryItem; level: number }) => {
  const [expanded, setExpanded] = useState(false);
  const hasChildren = item.children && item.children.length > 0;

  return (
    <>
      <tr>
        <td>{item.identifier}</td>
        <td className="task-name-cell" style={{ paddingLeft: `${level * 20 + 12}px`, textAlign: 'left' }}>
          {hasChildren && (
            <span className="tree-toggle" onClick={() => setExpanded(!expanded)}>
              {expanded ? '▼' : '▶'}
            </span>
          )}
          {!hasChildren && <span className="tree-toggle"></span>}
          {item.name?.trim()}
        </td>
        <td>{formatDate(item.plannedStartDate)}</td>
        <td>{formatDate(item.plannedEndDate)}</td>
        <td>{formatDate(item.actualStartDate)}</td>
        <td>{formatDate(item.actualEndDate)}</td>
        <td className={getLeadLagClass(item.leadLagDays)}>
          {formatLeadLag(item.leadLagDays)}
        </td>
        <td className="status-cell"><StatusIcon status={item.status} isDeviation={item.isDeviation} /></td>
        <td>{item.contractor || '-'}</td>
      </tr>
      {expanded && item.children && item.children.map((child) => (
        <TaskTreeRow key={child.id} item={child} level={level + 1} />
      ))}
    </>
  );
};

function formatDate(dateStr: string | null) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatNumber(num: number | undefined) {
  if (num === undefined || num === null) return '0';
  return num.toLocaleString('ru-RU').replace(/,/g, ' ');
}

function formatLeadLag(val: number | null) {
  if (val === null || val === undefined) return '';
  return val;
}

function getLeadLagClass(val: number | null) {
  if (val && val > 0) return 'lead-lag-positive';
  if (val && val < 0) return 'lead-lag-negative';
  return '';
}

const StatusIcon = ({ status, isDeviation = false, size = 24 }: { status: string, isDeviation?: boolean, size?: number }) => {
  // Отклонение имеет приоритет - показываем красный если флаг установлен
  if (isDeviation) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="10" fill="#EF4444" />
        <path d="M12 8V12M12 16h.01" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    );
  }
  // Завершено - зелёная галочка
  if (status === 'completed') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="10" fill="#10B981" />
        <path d="M8 12L11 15L16 9" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    );
  }
  // В работе - синий с точкой
  if (status === 'in_progress') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="10" fill="#3B82F6" />
        <circle cx="12" cy="12" r="3" fill="white"/>
      </svg>
    );
  }
  // Недостаточно данных - оранжевый с вопросом
  if (status === 'insufficient_data') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="12" r="10" fill="#F97316" />
        <text x="12" y="16" textAnchor="middle" fill="white" fontSize="12" fontWeight="bold">?</text>
      </svg>
    );
  }
  // Не начато - серый контур
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="#9CA3AF" strokeWidth="2" fill="none" />
    </svg>
  );
};

function getStatusText(status: string, isDeviation?: boolean) {
  const baseText = (() => {
    switch (status) {
      case 'completed': return 'Завершено';
      case 'in_progress': return 'В работе';
      case 'not_started': return 'Не начато';
      case 'insufficient_data': return 'Недостаточно данных';
      default: return 'Неизвестно';
    }
  })();
  
  // Добавляем пометку об отклонении если флаг установлен
  if (isDeviation) {
    return `${baseText} (отклонение)`;
  }
  return baseText;
}
