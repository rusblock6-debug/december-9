import React, { useState } from 'react';
import {
  AnalysisResult,
  ImportResult,
  RootRowBehavior,
} from '../../types/domain';
import { analyzeSchedule, importSchedule, uploadSchedule } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import '../../styles/import-wizard.css';

type WizardStep = 'upload' | 'preview' | 'result';

export const ImportWizard: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const [step, setStep] = useState<WizardStep>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [skipHeaderRow, setSkipHeaderRow] = useState<boolean>(true);
  const [rootBehavior, setRootBehavior] = useState<RootRowBehavior>('create_root');
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      setFile(selectedFile);
      setFileId(null);
      setError(null);
      setUploading(true);

      try {
        const res = await uploadSchedule(selectedFile);
        setFileId(res.file_id);
      } catch (err: any) {
        console.error(err);
        setError('Ошибка загрузки файла');
      } finally {
        setUploading(false);
      }
    }
  };

  const handleAnalyze = async () => {
    if (!fileId) return;

    setLoading(true);
    setError(null);

    try {
      const result = await analyzeSchedule(fileId);
      setAnalysis(result);
      setStep('preview');
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.detail || 'Ошибка анализа файла');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    if (!fileId) return;

    setLoading(true);
    setError(null);

    try {
      const result = await importSchedule(
        fileId, 
        { 
          skip_header_row: skipHeaderRow,
          root_row_behavior: rootBehavior 
        },
        user?.email,
        file?.name  // Pass original filename
      );
      setImportResult(result);
      setStep('result');
      // Refresh the latest import info in navbar
      if ((window as any).__refreshLatestImport) {
        (window as any).__refreshLatestImport();
      }
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.detail || 'Ошибка импорта');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setStep('upload');
    setFile(null);
    setFileId(null);
    setAnalysis(null);
    setSkipHeaderRow(true);
    setRootBehavior('create_root');
    setImportResult(null);
    setError(null);
    const fileInput = document.querySelector('.import-wizard__file-input') as HTMLInputElement;
    if (fileInput) fileInput.value = '';
  };

  return (
    <div className="import-wizard">
      <h2 className="import-wizard__title">Мастер импорта графика</h2>

      {error && (
        <div className="import-wizard__error">
          <strong>Ошибка:</strong> {error}
        </div>
      )}

      {step === 'upload' && (
        <div className="import-wizard__step">
          <h3>Шаг 1: Загрузка файла</h3>
          <p>Выберите файл Excel (график Primavera) для анализа и импорта.</p>
          <p className="import-wizard__hint">
            Формат: объекты определяются по структуре (код и название в одной ячейке), 
            задачи — код в колонке A, название в колонке B.
          </p>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={handleFileSelect}
            className="import-wizard__file-input"
          />
          {file && (
            <div className="import-wizard__file-info">
              <p>
                <strong>Выбран файл:</strong> {file.name}
              </p>
              <button
                onClick={handleAnalyze}
                disabled={loading || uploading || !fileId}
                className="import-wizard__button import-wizard__button--primary"
              >
                {uploading ? 'Загрузка...' : loading ? 'Анализ...' : 'Анализировать файл'}
              </button>
            </div>
          )}
        </div>
      )}

      {step === 'preview' && analysis && (
        <div className="import-wizard__step">
          <h3>Шаг 2: Предпросмотр</h3>
          
          <div className="import-wizard__preview-stats">
            <div className="preview-stat">
              <span className="preview-stat__value">{analysis.total_rows}</span>
              <span className="preview-stat__label">Всего строк</span>
            </div>
            <div className="preview-stat">
              <span className="preview-stat__value">{analysis.objects_count}</span>
              <span className="preview-stat__label">Объектов</span>
            </div>
            <div className="preview-stat">
              <span className="preview-stat__value">{analysis.tasks_count}</span>
              <span className="preview-stat__label">Задач</span>
            </div>
            <div className="preview-stat">
              <span className="preview-stat__value">{(analysis.object_levels || []).length}</span>
              <span className="preview-stat__label">Уровней объектов</span>
            </div>
            <div className="preview-stat">
              <span className="preview-stat__value">{(analysis.task_levels || []).length}</span>
              <span className="preview-stat__label">Уровней задач</span>
            </div>
          </div>

          <div className="import-wizard__preview-details">
            {(analysis.object_levels || []).length > 0 && (
              <div className="preview-section">
                <h4>Уровни объектов</h4>
                <ul className="preview-samples preview-samples--levels">
                  {(analysis.object_levels || []).map((level) => (
                    <li key={level}>
                      <span className="preview-level-badge">Уровень {level}</span>
                      {analysis.sample_objects?.[level] && (
                        <span className="preview-level-example">{analysis.sample_objects[level]}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(analysis.task_levels || []).length > 0 && (
              <div className="preview-section">
                <h4>Уровни задач</h4>
                <ul className="preview-samples preview-samples--levels">
                  {(analysis.task_levels || []).map((level) => (
                    <li key={level}>
                      <span className="preview-level-badge">Уровень {level}</span>
                      {analysis.sample_tasks?.[level] && (
                        <span className="preview-level-example">{analysis.sample_tasks[level]}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="import-wizard__config-section">
            <h4>Первая строка файла (заголовок таблицы)</h4>
            <p className="import-wizard__config-hint">
              Обычно первая строка Excel содержит названия колонок ("Ид. операции", "Название операции" и т.д.)
            </p>
            <label className="import-wizard__checkbox">
              <input
                type="checkbox"
                checked={skipHeaderRow}
                onChange={(e) => setSkipHeaderRow(e.target.checked)}
              />
              Пропустить первую строку (это заголовок таблицы)
            </label>
          </div>

          <div className="import-wizard__config-section">
            <h4>Объект первого уровня (корень проекта)</h4>
            <p className="import-wizard__config-hint">
              Первый объект в файле (например, "P03 Волковское МР") — это корневой объект проекта.
            </p>
            <label>
              <input
                type="radio"
                name="root_behavior"
                value="create_root"
                checked={rootBehavior === 'create_root'}
                onChange={() => setRootBehavior('create_root')}
              />
              Создать как корневой объект (рекомендуется)
            </label>
            <label>
              <input
                type="radio"
                name="root_behavior"
                value="skip"
                checked={rootBehavior === 'skip'}
                onChange={() => setRootBehavior('skip')}
              />
              Пропустить (не импортировать корневой объект)
            </label>
            <label>
              <input
                type="radio"
                name="root_behavior"
                value="ignore"
                checked={rootBehavior === 'ignore'}
                onChange={() => setRootBehavior('ignore')}
              />
              Обработать как обычный объект (без особой логики)
            </label>
          </div>

          <div className="import-wizard__actions">
            <button
              onClick={() => setStep('upload')}
              className="import-wizard__button import-wizard__button--secondary"
            >
              Назад к загрузке
            </button>
            <button
              onClick={handleImport}
              disabled={loading}
              className="import-wizard__button import-wizard__button--primary"
            >
              {loading ? 'Импорт...' : 'Импортировать'}
            </button>
          </div>
        </div>
      )}

      {step === 'result' && importResult && (
        <div className="import-wizard__step">
          <h3>Шаг 3: Результат импорта</h3>
          
          <div className="import-stats-group">
            <h4>Объекты</h4>
            <div className="import-stats-summary">
              <div className="stat-item created">
                <span className="label">Создано:</span>
                <span className="value">{importResult.objects.created}</span>
              </div>
              <div className="stat-item updated">
                <span className="label">Обновлено:</span>
                <span className="value">{importResult.objects.updated}</span>
              </div>
              <div className="stat-item unchanged">
                <span className="label">Без изменений:</span>
                <span className="value">{importResult.objects.unchanged}</span>
              </div>
              <div className="stat-item total">
                <span className="label">Всего:</span>
                <span className="value">{importResult.objects.total}</span>
              </div>
            </div>
            
            {Object.keys(importResult.objects.by_level).length > 0 && (
              <table className="import-stats-details">
                <thead>
                  <tr>
                    <th>Уровень</th>
                    <th>Всего</th>
                    <th>Создано</th>
                    <th>Обновлено</th>
                    <th>Без изменений</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(importResult.objects.by_level).sort(([a], [b]) => Number(a) - Number(b)).map(([level, detail]) => (
                    <tr key={level}>
                      <td>Уровень {level}</td>
                      <td>{detail.total}</td>
                      <td className={detail.created > 0 ? 'text-green' : ''}>{detail.created}</td>
                      <td className={detail.updated > 0 ? 'text-orange' : ''}>{detail.updated}</td>
                      <td className="text-gray">{detail.unchanged}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="import-stats-group">
            <h4>Задачи</h4>
            <div className="import-stats-summary">
              <div className="stat-item created">
                <span className="label">Создано:</span>
                <span className="value">{importResult.tasks.created}</span>
              </div>
              <div className="stat-item updated">
                <span className="label">Обновлено:</span>
                <span className="value">{importResult.tasks.updated}</span>
              </div>
              <div className="stat-item unchanged">
                <span className="label">Без изменений:</span>
                <span className="value">{importResult.tasks.unchanged}</span>
              </div>
              <div className="stat-item total">
                <span className="label">Всего:</span>
                <span className="value">{importResult.tasks.total}</span>
              </div>
            </div>
            
            {Object.keys(importResult.tasks.by_level).length > 0 && (
              <table className="import-stats-details">
                <thead>
                  <tr>
                    <th>Уровень</th>
                    <th>Всего</th>
                    <th>Создано</th>
                    <th>Обновлено</th>
                    <th>Без изменений</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(importResult.tasks.by_level).sort(([a], [b]) => Number(a) - Number(b)).map(([level, detail]) => (
                    <tr key={level}>
                      <td>Уровень {level}</td>
                      <td>{detail.total}</td>
                      <td className={detail.created > 0 ? 'text-green' : ''}>{detail.created}</td>
                      <td className={detail.updated > 0 ? 'text-orange' : ''}>{detail.updated}</td>
                      <td className="text-gray">{detail.unchanged}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="import-wizard__actions">
            <button
              onClick={handleReset}
              className="import-wizard__button import-wizard__button--primary"
            >
              Импортировать новый файл
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
