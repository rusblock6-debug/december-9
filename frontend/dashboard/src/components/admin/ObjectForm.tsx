import { FormEvent, useEffect, useState } from 'react';

import type { ProjectObject } from '../../types/domain';
import { useDashboardStore } from '../../store/dashboardStore';

interface ObjectFormProps {
  object?: ProjectObject;
  onClose: () => void;
  onSave: () => void;
}

export const ObjectForm = ({ object, onClose, onSave }: ObjectFormProps) => {
  const { rootObjects, createObject, updateObjectFull } = useDashboardStore((state) => ({
    rootObjects: state.rootObjects,
    createObject: state.createObject,
    updateObjectFull: state.updateObjectFull,
  }));

  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: object?.name ?? '',
    displayNumber: object?.displayNumber ?? null,
    parentId: object?.parentId ?? null,
    status: object?.status ?? 'in_progress',
    blocker: object?.blocker ?? '',
    contractEndDate: object?.contractEndDate ?? '',
    actualEndDate: object?.actualEndDate ?? '',
    leadLagDays: object?.leadLagDays ?? null,
    completionPercentage: object?.completionPercentage ?? 0,
    documentationStatus: object?.documentationStatus ?? '',
  });

  const allObjects = collectAllObjects(rootObjects);
  const availableParents = allObjects.filter((obj) => obj.id !== object?.id);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);

    try {
      const payload = {
        name: formData.name,
        displayNumber: formData.displayNumber,
        parentId: formData.parentId || null,
        status: formData.status,
        blocker: formData.blocker || null,
        contractEndDate: formData.contractEndDate || null,
        actualEndDate: formData.actualEndDate || null,
        leadLagDays: formData.leadLagDays,
        completionPercentage: formData.completionPercentage,
        documentationStatus: formData.documentationStatus || null,
      };

      if (object) {
        await updateObjectFull(object.id, payload);
      } else {
        await createObject(payload);
      }

      onSave();
    } catch (error) {
      console.error('Failed to save object:', error);
      alert('Ошибка при сохранении объекта');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{object ? 'Редактировать объект' : 'Создать объект'}</h2>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="object-form">
          <div className="form-grid">
            <label className="form-field">
              <span className="form-label">Название *</span>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                required
                className="form-input"
              />
            </label>

            <label className="form-field">
              <span className="form-label">Номер для отображения</span>
              <input
                type="number"
                value={formData.displayNumber ?? ''}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, displayNumber: e.target.value ? Number(e.target.value) : null }))
                }
                className="form-input"
              />
            </label>

            <label className="form-field">
              <span className="form-label">Родительский объект</span>
              <select
                value={formData.parentId ?? ''}
                onChange={(e) => setFormData((prev) => ({ ...prev, parentId: e.target.value || null }))}
                className="form-select"
              >
                <option value="">Корневой уровень</option>
                {availableParents.map((obj) => (
                  <option key={obj.id} value={obj.id}>
                    {'  '.repeat(obj.level)} {obj.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="form-field">
              <span className="form-label">Статус *</span>
              <select
                value={formData.status}
                onChange={(e) => setFormData((prev) => ({ ...prev, status: e.target.value as 'completed' | 'in_progress' | 'not_started' | 'insufficient_data' }))}
                className="form-select"
                required
              >
                <option value="completed">Завершено</option>
                <option value="in_progress">В работе</option>
                <option value="not_started">Не начато</option>
                <option value="insufficient_data">Недостаточно данных</option>
              </select>
            </label>

            <label className="form-field form-field--full">
              <span className="form-label">Блокер</span>
              <textarea
                value={formData.blocker}
                onChange={(e) => setFormData((prev) => ({ ...prev, blocker: e.target.value }))}
                className="form-textarea"
                rows={3}
              />
            </label>

            <label className="form-field">
              <span className="form-label">Плановая дата по договору</span>
              <input
                type="date"
                value={formData.contractEndDate}
                onChange={(e) => setFormData((prev) => ({ ...prev, contractEndDate: e.target.value }))}
                className="form-input"
              />
            </label>

            <label className="form-field">
              <span className="form-label">Плановая дата по факту</span>
              <input
                type="date"
                value={formData.actualEndDate}
                onChange={(e) => setFormData((prev) => ({ ...prev, actualEndDate: e.target.value }))}
                className="form-input"
              />
            </label>

            <label className="form-field">
              <span className="form-label">Отставание/опережение (дней)</span>
              <input
                type="number"
                value={formData.leadLagDays ?? ''}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, leadLagDays: e.target.value ? Number(e.target.value) : null }))
                }
                className="form-input"
              />
            </label>

            <label className="form-field">
              <span className="form-label">Процент готовности *</span>
              <input
                type="number"
                min="0"
                max="100"
                value={formData.completionPercentage}
                onChange={(e) => setFormData((prev) => ({ ...prev, completionPercentage: Number(e.target.value) }))}
                className="form-input"
                required
              />
            </label>

            <label className="form-field form-field--full">
              <span className="form-label">Статус документации</span>
              <input
                type="text"
                value={formData.documentationStatus}
                onChange={(e) => setFormData((prev) => ({ ...prev, documentationStatus: e.target.value }))}
                className="form-input"
              />
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={loading}>
              Отменить
            </button>
            <button type="submit" className="btn btn--primary" disabled={loading}>
              {loading ? 'Сохранение...' : object ? 'Сохранить' : 'Создать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

function collectAllObjects(roots: ProjectObject[]): ProjectObject[] {
  const allObjects: ProjectObject[] = [];
  const traverse = (node: ProjectObject) => {
    allObjects.push(node);
    node.children?.forEach(traverse);
  };
  roots.forEach(traverse);
  return allObjects;
}

