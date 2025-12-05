import { useState, useEffect, FormEvent } from 'react';
import { useDashboardStore } from '../../store/dashboardStore';
import { resetSystemData, fetchSchemes, fetchObjectsTree, SchemeListItem } from '../../services/api';
import type { ProjectObject } from '../../types/domain';

// Common timezones for Russia
const TIMEZONES = [
  { value: 'Europe/Kaliningrad', label: 'Калининград (UTC+2)', offset: 2 },
  { value: 'Europe/Moscow', label: 'Москва (UTC+3)', offset: 3 },
  { value: 'Europe/Samara', label: 'Самара (UTC+4)', offset: 4 },
  { value: 'Asia/Yekaterinburg', label: 'Екатеринбург (UTC+5)', offset: 5 },
  { value: 'Asia/Omsk', label: 'Омск (UTC+6)', offset: 6 },
  { value: 'Asia/Krasnoyarsk', label: 'Красноярск (UTC+7)', offset: 7 },
  { value: 'Asia/Irkutsk', label: 'Иркутск (UTC+8)', offset: 8 },
  { value: 'Asia/Yakutsk', label: 'Якутск (UTC+9)', offset: 9 },
  { value: 'Asia/Vladivostok', label: 'Владивосток (UTC+10)', offset: 10 },
  { value: 'Asia/Magadan', label: 'Магадан (UTC+11)', offset: 11 },
  { value: 'Asia/Kamchatka', label: 'Камчатка (UTC+12)', offset: 12 },
];

export const SystemSettingsTab = () => {
  const { surfaces, loadSurfaces, updateSurfaceConfig } = useDashboardStore(
    (state) => ({
      surfaces: state.surfaces,
      loadSurfaces: state.loadSurfaces,
      updateSurfaceConfig: state.updateSurfaceConfig,
    }),
  );

  // Find the default dashboard surface (with isDefaultDashboard: true), fallback to first
  const currentSurface = surfaces.find(s => s.attributes?.isDefaultDashboard === true) || surfaces[0];

  const [dashboardObjectLevels, setDashboardObjectLevels] = useState<number[]>([1]);
  const [defaultSchemeId, setDefaultSchemeId] = useState<string>('');
  const [countdownTargetDate, setCountdownTargetDate] = useState<string>('');
  const [countdownLabel, setCountdownLabel] = useState<string>('До запуска');
  const [timezone, setTimezone] = useState<string>('Asia/Yekaterinburg');
  const [schemes, setSchemes] = useState<SchemeListItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  
  // OF sub-dashboard settings
  const [ofParentObjectId, setOfParentObjectId] = useState<string>('');
  const [ofSurfaceId, setOfSurfaceId] = useState<string>('');
  const [ofCountdownTargetDate, setOfCountdownTargetDate] = useState<string>('');
  const [ofCountdownLabel, setOfCountdownLabel] = useState<string>('До запуска');
  const [allObjects, setAllObjects] = useState<ProjectObject[]>([]);
  
  // Scheme editor settings
  const [undoBufferSize, setUndoBufferSize] = useState<number>(10);

  // Quick load surfaces (doesn't wait for objects)
  useEffect(() => {
    loadSurfaces();
  }, [loadSurfaces]);

  useEffect(() => {
    if (currentSurface?.attributes) {
      const levels = currentSurface.attributes.dashboardObjectLevels || 
                     (currentSurface.attributes.dashboardObjectLevel ? [currentSurface.attributes.dashboardObjectLevel] : [1]);
      setDashboardObjectLevels(Array.isArray(levels) ? levels : [levels]);
      setDefaultSchemeId(currentSurface.attributes.defaultSchemeId || currentSurface.attributes.defaultSchemeObjectId || '');
      setCountdownTargetDate(currentSurface.attributes.countdownTargetDate || '');
      setCountdownLabel(currentSurface.attributes.countdownLabel || 'До запуска');
      setTimezone(currentSurface.attributes.timezone || 'Asia/Yekaterinburg');
      // OF sub-dashboard settings
      setOfParentObjectId(currentSurface.attributes.ofParentObjectId || '');
      setOfSurfaceId(currentSurface.attributes.ofSurfaceId || '');
      setOfCountdownTargetDate(currentSurface.attributes.ofCountdownTargetDate || '');
      setOfCountdownLabel(currentSurface.attributes.ofCountdownLabel || 'До запуска');
      // Scheme editor settings
      setUndoBufferSize(currentSurface.attributes.undoBufferSize || 10);
    }
  }, [currentSurface]);

  useEffect(() => {
    const loadSchemes = async () => {
      try {
        const data = await fetchSchemes();
        setSchemes(data);
      } catch (error) {
        console.error('Failed to load schemes', error);
      }
    };
    loadSchemes();
  }, []);

  // Load level 1 objects for OF parent selection (same level as Обогатительная фабрика)
  useEffect(() => {
    const loadObjects = async () => {
      try {
        const data = await fetchObjectsTree();
        // Only get level 1 objects (direct children of root)
        const level1Objects = data.filter(obj => obj.level === 2);
        setAllObjects(level1Objects);
      } catch (error) {
        console.error('Failed to load objects', error);
      }
    };
    loadObjects();
  }, []);

  const handleLevelToggle = (level: number) => {
    setDashboardObjectLevels(prev => {
      if (prev.includes(level)) {
        if (prev.length === 1) return prev;
        return prev.filter(l => l !== level);
      } else {
        return [...prev, level].sort();
      }
    });
  };

  const handleResetData = async () => {
    if (
      confirm(
        'Вы уверены, что хотите удалить ВСЕ данные (объекты, задачи)? Это действие нельзя отменить.'
      )
    ) {
      setIsResetting(true);
      try {
        await resetSystemData();
        alert('Данные успешно сброшены. Обновите страницу для применения.');
        window.location.reload();
      } catch (error) {
        console.error(error);
        alert('Ошибка при сбросе данных.');
      } finally {
        setIsResetting(false);
      }
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentSurface) return;

    setIsSaving(true);
    setSaveSuccess(false);
    try {
      await updateSurfaceConfig(currentSurface.id, {
        attributes: {
          ...currentSurface.attributes,
          dashboardObjectLevels,
          defaultSchemeId,
          countdownTargetDate: countdownTargetDate || null,
          countdownLabel,
          timezone,
          // OF sub-dashboard settings
          ofParentObjectId: ofParentObjectId || null,
          ofSurfaceId: ofSurfaceId || null,
          ofCountdownTargetDate: ofCountdownTargetDate || null,
          ofCountdownLabel,
          // Scheme editor settings
          undoBufferSize,
        },
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      console.error('Не удалось сохранить настройки', error);
      alert('Ошибка при сохранении настроек. Попробуйте еще раз.');
    } finally {
      setIsSaving(false);
    }
  };

  const selectedTimezone = TIMEZONES.find(tz => tz.value === timezone);

  return (
    <div className="settings-page">
      <div className="settings-page__header">
        <h1 className="settings-page__title">Настройки системы</h1>
        <p className="settings-page__subtitle">
          Управление параметрами отображения дашборда и системными настройками
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="settings-grid">
          {/* Display Settings */}
          <div className="settings-card">
            <div className="settings-card__header">
              <div className="settings-card__icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
                  <line x1="8" y1="21" x2="16" y2="21"/>
                  <line x1="12" y1="17" x2="12" y2="21"/>
                </svg>
              </div>
              <div>
                <h3 className="settings-card__title">Отображение дашборда</h3>
                <p className="settings-card__description">Настройки главного экрана</p>
              </div>
            </div>
            
            <div className="settings-card__content">
              <div className="form-field">
                <label className="form-label">Уровни объектов</label>
                <div className="checkbox-group">
                  {[1, 2, 3].map(level => (
                    <label key={level} className="checkbox-item">
                      <input
                        type="checkbox"
                        checked={dashboardObjectLevels.includes(level)}
                        onChange={() => handleLevelToggle(level)}
                      />
                      <span className="checkbox-checkmark"></span>
                      <span className="checkbox-label">
                        Уровень {level}
                        {level === 1 && <span className="checkbox-hint">корневые</span>}
                      </span>
                    </label>
                  ))}
                </div>
                <p className="form-hint">Какие уровни иерархии показывать на главной</p>
              </div>
            </div>
          </div>

          {/* Scheme Settings */}
          <div className="settings-card">
            <div className="settings-card__header">
              <div className="settings-card__icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/>
                  <line x1="16" y1="13" x2="8" y2="13"/>
                  <line x1="16" y1="17" x2="8" y2="17"/>
                </svg>
              </div>
              <div>
                <h3 className="settings-card__title">Технологическая схема</h3>
                <p className="settings-card__description">Схема по умолчанию для ОФ</p>
              </div>
            </div>
            
            <div className="settings-card__content">
              <div className="form-field">
                <label className="form-label">Схема по умолчанию</label>
                <select
                  className="form-select"
                  value={defaultSchemeId}
                  onChange={(e) => setDefaultSchemeId(e.target.value)}
                >
                  <option value="">Не выбрано</option>
                  {schemes.map(scheme => (
                    <option key={scheme.id} value={scheme.id}>{scheme.name}</option>
                  ))}
                </select>
                <p className="form-hint">Отображается на странице «Тех. схема ОФ»</p>
              </div>
              <div className="form-field" style={{ marginTop: '16px' }}>
                <label className="form-label">Размер буфера отмены</label>
                <input
                  type="number"
                  className="form-input"
                  min={1}
                  max={50}
                  value={undoBufferSize}
                  onChange={(e) => setUndoBufferSize(Math.max(1, Math.min(50, parseInt(e.target.value) || 10)))}
                  style={{ width: '100px' }}
                />
                <p className="form-hint">Количество шагов отмены в редакторе схем (1-50)</p>
              </div>
            </div>
          </div>

          {/* Timezone Settings */}
          <div className="settings-card">
            <div className="settings-card__header">
              <div className="settings-card__icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="10"/>
                  <polyline points="12 6 12 12 16 14"/>
                </svg>
              </div>
              <div>
                <h3 className="settings-card__title">Часовой пояс</h3>
                <p className="settings-card__description">Для отображения времени</p>
              </div>
            </div>
            
            <div className="settings-card__content">
              <div className="form-field">
                <label className="form-label">Часовой пояс системы</label>
                <select
                  className="form-select"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {TIMEZONES.map(tz => (
                    <option key={tz.value} value={tz.value}>{tz.label}</option>
                  ))}
                </select>
                <p className="form-hint">
                  Текущее время: {selectedTimezone ? `UTC+${selectedTimezone.offset}` : 'UTC+3'}
                </p>
              </div>
            </div>
          </div>

          {/* Countdown Settings */}
          <div className="settings-card settings-card--wide">
            <div className="settings-card__header">
              <div className="settings-card__icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 22h14"/>
                  <path d="M5 2h14"/>
                  <path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/>
                  <path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>
                </svg>
              </div>
              <div>
                <h3 className="settings-card__title">Обратный отсчёт</h3>
                <p className="settings-card__description">Панель с таймером на дашборде</p>
              </div>
            </div>
            
            <div className="settings-card__content">
              <div className="form-row">
                <div className="form-field">
                  <label className="form-label">Целевая дата</label>
                  <input
                    type="date"
                    className="form-input"
                    value={countdownTargetDate}
                    onChange={(e) => setCountdownTargetDate(e.target.value)}
                  />
                  <p className="form-hint">Оставьте пустым, чтобы скрыть</p>
                </div>
                <div className="form-field">
                  <label className="form-label">Текст метки</label>
                  <input
                    type="text"
                    className="form-input"
                    value={countdownLabel}
                    onChange={(e) => setCountdownLabel(e.target.value)}
                    placeholder="До запуска"
                  />
                  <p className="form-hint">Отображается над таймером</p>
                </div>
              </div>
            </div>
          </div>

          {/* OF Sub-dashboard Settings */}
          <div className="settings-card settings-card--wide">
            <div className="settings-card__header">
              <div className="settings-card__icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                  <line x1="3" y1="9" x2="21" y2="9"/>
                  <line x1="9" y1="21" x2="9" y2="9"/>
                </svg>
              </div>
              <div>
                <h3 className="settings-card__title">Под-дашборд ОФ</h3>
                <p className="settings-card__description">Настройки вкладки «ОФ» на главной странице</p>
              </div>
            </div>
            
            <div className="settings-card__content">
              <div className="form-row">
                <div className="form-field">
                  <label className="form-label">Родительский объект ОФ</label>
                  <select
                    className="form-select"
                    value={ofParentObjectId}
                    onChange={(e) => setOfParentObjectId(e.target.value)}
                  >
                    <option value="">Не выбрано</option>
                    {allObjects.map(obj => (
                      <option key={obj.id} value={obj.id}>
                        {obj.path} — {obj.name}
                      </option>
                    ))}
                  </select>
                  <p className="form-hint">При переключении на ОФ будут показаны дочерние объекты</p>
                </div>
                <div className="form-field">
                  <label className="form-label">Карта для ОФ</label>
                  <select
                    className="form-select"
                    value={ofSurfaceId}
                    onChange={(e) => setOfSurfaceId(e.target.value)}
                  >
                    <option value="">Не выбрано (использовать основную)</option>
                    {surfaces.map(surface => (
                      <option key={surface.id} value={surface.id}>{surface.name}</option>
                    ))}
                  </select>
                  <p className="form-hint">Карта, которая отображается при просмотре ОФ</p>
                </div>
              </div>
              <div className="form-row" style={{ marginTop: '16px' }}>
                <div className="form-field">
                  <label className="form-label">Целевая дата (таймер ОФ)</label>
                  <input
                    type="date"
                    className="form-input"
                    value={ofCountdownTargetDate}
                    onChange={(e) => setOfCountdownTargetDate(e.target.value)}
                  />
                  <p className="form-hint">Оставьте пустым, чтобы скрыть таймер на ОФ</p>
                </div>
                <div className="form-field">
                  <label className="form-label">Текст метки (таймер ОФ)</label>
                  <input
                    type="text"
                    className="form-input"
                    value={ofCountdownLabel}
                    onChange={(e) => setOfCountdownLabel(e.target.value)}
                    placeholder="До запуска"
                  />
                  <p className="form-hint">Отображается над таймером на дашборде ОФ</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="settings-actions">
          <button
            type="submit"
            className={`btn-save ${saveSuccess ? 'btn-save--success' : ''}`}
            disabled={isSaving}
          >
            {isSaving ? (
              <>
                <svg className="btn-spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
                </svg>
                Сохранение...
              </>
            ) : saveSuccess ? (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="20 6 9 17 4 12"/>
                </svg>
                Сохранено
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                  <polyline points="17 21 17 13 7 13 7 21"/>
                  <polyline points="7 3 7 8 15 8"/>
                </svg>
                Сохранить настройки
              </>
            )}
          </button>
        </div>
      </form>

      {/* Danger Zone */}
      <div className="danger-zone">
        <div className="danger-zone__header">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/>
            <line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
          <h3>Опасная зона</h3>
        </div>
        <p className="danger-zone__text">
          Сброс данных удалит все объекты и задачи без возможности восстановления. 
          Настройки системы сохранятся.
        </p>
        <button
          type="button"
          onClick={handleResetData}
          disabled={isResetting}
          className="btn-danger"
        >
          {isResetting ? 'Удаление...' : 'Сбросить все данные'}
        </button>
      </div>
    </div>
  );
};
