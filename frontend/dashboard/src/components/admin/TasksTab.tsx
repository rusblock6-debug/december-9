import { useState, useEffect } from 'react';
import { ImportWizard } from './ImportWizard';
import { fetchSystemStats } from '../../services/api';
import { SystemStats } from '../../types/domain';

export const TasksTab = () => {
  const [showWizard, setShowWizard] = useState(false);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [loading, setLoading] = useState(false);

  const loadStats = async () => {
    setLoading(true);
    try {
      const data = await fetchSystemStats();
      setStats(data);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!showWizard) {
      loadStats();
    }
  }, [showWizard]);

  if (showWizard) {
    return (
      <div className="tasks-tab">
        <div style={{ marginBottom: '20px' }}>
          <button
            className="btn btn--secondary"
            onClick={() => setShowWizard(false)}
          >
            ← Назад к статистике
          </button>
        </div>
        <ImportWizard />
      </div>
    );
  }

  return (
    <div className="tasks-tab">
      <div
        className="tasks-tab__header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '24px',
        }}
      >
        <h2>Реестр задач и объектов</h2>
        <button className="btn btn--primary" onClick={() => setShowWizard(true)}>
          Импорт / Обновление графика
        </button>
      </div>

      {loading ? (
        <p>Загрузка статистики...</p>
      ) : stats ? (
        <div className="stats-container">
          <div className="stats-section">
            <h3>Объекты в системе</h3>
            <div className="stats-summary-card">
              <div className="stat-big">
                <span className="value">
                  {Object.values(stats.objects).reduce((a, b) => a + b, 0)}
                </span>
                <span className="label">Всего объектов</span>
              </div>
            </div>
            <table className="stats-table">
              <thead>
                <tr>
                  <th>Уровень</th>
                  <th>Количество</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(stats.objects)
                  .sort((a, b) => Number(a[0]) - Number(b[0]))
                  .map(([level, count]) => (
                    <tr key={level}>
                      <td>Уровень {level}</td>
                      <td>{count}</td>
                    </tr>
                  ))}
                {Object.keys(stats.objects).length === 0 && (
                  <tr>
                    <td colSpan={2} style={{ textAlign: 'center', color: '#666' }}>
                      Нет объектов
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="stats-section">
            <h3>Задачи в системе</h3>
            <div className="stats-summary-card">
              <div className="stat-big">
                <span className="value">
                  {Object.values(stats.tasks).reduce((a, b) => a + b, 0)}
                </span>
                <span className="label">Всего задач</span>
              </div>
            </div>
            <table className="stats-table">
              <thead>
                <tr>
                  <th>Уровень</th>
                  <th>Количество</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(stats.tasks)
                  .sort((a, b) => Number(a[0]) - Number(b[0]))
                  .map(([level, count]) => (
                    <tr key={level}>
                      <td>Уровень {level}</td>
                      <td>{count}</td>
                    </tr>
                  ))}
                {Object.keys(stats.tasks).length === 0 && (
                  <tr>
                    <td colSpan={2} style={{ textAlign: 'center', color: '#666' }}>
                      Нет задач
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <p>Не удалось загрузить статистику.</p>
      )}

      <style>{`
        .stats-container {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 32px;
        }
        
        .stats-section h3 {
          margin-top: 0;
          margin-bottom: 16px;
          color: #374151;
        }

        .stats-summary-card {
          background: #F3F4F6;
          border-radius: 8px;
          padding: 20px;
          margin-bottom: 16px;
          text-align: center;
        }

        .stat-big .value {
          display: block;
          font-size: 36px;
          font-weight: 700;
          color: #1F2937;
          line-height: 1;
          margin-bottom: 4px;
        }

        .stat-big .label {
          font-size: 14px;
          color: #6B7280;
          font-weight: 500;
        }

        .stats-table {
          width: 100%;
          border-collapse: collapse;
          background: #fff;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
          overflow: hidden;
        }

        .stats-table th,
        .stats-table td {
          padding: 12px 16px;
          text-align: left;
          border-bottom: 1px solid #E5E7EB;
        }

        .stats-table th {
          background: #F9FAFB;
          font-weight: 600;
          color: #4B5563;
          font-size: 14px;
        }

        .stats-table td {
          color: #1F2937;
          font-size: 14px;
        }

        .stats-table tr:last-child td {
          border-bottom: none;
        }
      `}</style>
    </div>
  );
};
