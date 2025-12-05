import { useEffect, useState, FormEvent } from 'react';

import { 
  fetchRoles, 
  fetchPermissions, 
  createRole,
  deleteRole,
  type Role, 
  type Permission,
  type CreateRolePayload,
} from '../../services/api';

export const RolesTab = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRole, setSelectedRole] = useState<Role | undefined>();
  const [userCounts, setUserCounts] = useState<Record<string, number>>({});
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    loadRolesAndPermissions();
  }, []);

  const loadRolesAndPermissions = async () => {
    setLoading(true);
    try {
      const [rolesData, permissionsData] = await Promise.all([fetchRoles(), fetchPermissions()]);
      setRoles(rolesData);
      setPermissions(permissionsData);
      
      // TODO: fetch real user counts from API
      const counts: Record<string, number> = {};
      rolesData.forEach((role) => {
        counts[role.id] = 0; // Placeholder
      });
      setUserCounts(counts);
    } catch (error) {
      console.error('Failed to load roles:', error);
      alert('Ошибка при загрузке ролей');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = () => {
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
  };

  const handleSaveRole = async () => {
    await loadRolesAndPermissions();
    handleCloseForm();
  };

  const handleDelete = async (role: Role) => {
    if (role.systemDefault) {
      alert('Нельзя удалить системную роль');
      return;
    }

    if (!window.confirm(`Вы уверены, что хотите удалить роль "${role.label}"?`)) {
      return;
    }

    try {
      await deleteRole(role.id);
      await loadRolesAndPermissions();
      if (selectedRole?.id === role.id) {
        setSelectedRole(undefined);
      }
      alert('Роль успешно удалена!');
    } catch (error) {
      console.error('Failed to delete role:', error);
      alert('Ошибка при удалении роли');
    }
  };

  return (
    <div className="roles-tab">
      <div className="roles-tab__header">
        <div>
          <h2>Роли и разрешения</h2>
          <p className="roles-tab__description">
            Управление ролями пользователей и их разрешениями. Системные роли нельзя удалить.
          </p>
        </div>
        <button type="button" className="btn btn--primary" onClick={handleCreate}>
          + Создать роль
        </button>
      </div>

      {loading ? (
        <div className="empty-state">Загрузка...</div>
      ) : (
        <div className="roles-tab__content">
          <div className="roles-grid">
            {roles.map((role) => (
              <div
                key={role.id}
                className={`role-card card ${selectedRole?.id === role.id ? 'role-card--selected' : ''}`}
                onClick={() => setSelectedRole(role)}
              >
                <div className="role-card__header">
                  <div>
                    <h3>{role.label}</h3>
                    <span className="role-card__name">{role.name}</span>
                  </div>
                  {role.systemDefault && (
                    <span className="role-card__badge">Системная</span>
                  )}
                </div>

                {role.description && (
                  <p className="role-card__description">{role.description}</p>
                )}

                <div className="role-card__stats">
                  <div className="stat-item">
                    <span className="stat-label">Разрешений</span>
                    <span className="stat-value">{role.permissions.length}</span>
                  </div>
                  <div className="stat-item">
                    <span className="stat-label">Пользователей</span>
                    <span className="stat-value">{userCounts[role.id] || 0}</span>
                  </div>
                </div>

                <div className="role-card__permissions">
                  {role.permissions.map((perm) => (
                    <span key={perm.code} className="permission-tag">
                      {getPermissionLabel(perm.code)}
                    </span>
                  ))}
                </div>

                {!role.systemDefault && (
                  <button
                    type="button"
                    className="btn btn--reject"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(role);
                    }}
                    style={{ marginTop: '12px', width: '100%', fontSize: '12px', padding: '6px 12px' }}
                  >
                    Удалить роль
                  </button>
                )}
              </div>
            ))}
          </div>

          {selectedRole && (
            <div className="role-details card">
              <div className="role-details__header">
                <h3>Детали роли: {selectedRole.label}</h3>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setSelectedRole(undefined)}
                >
                  Закрыть
                </button>
              </div>

              <div className="role-details__info">
                <div className="info-field">
                  <span className="info-label">Имя (код)</span>
                  <span className="info-value">{selectedRole.name}</span>
                </div>
                <div className="info-field">
                  <span className="info-label">Отображаемое имя</span>
                  <span className="info-value">{selectedRole.label}</span>
                </div>
                {selectedRole.description && (
                  <div className="info-field">
                    <span className="info-label">Описание</span>
                    <span className="info-value">{selectedRole.description}</span>
                  </div>
                )}
                <div className="info-field">
                  <span className="info-label">Тип</span>
                  <span className="info-value">
                    {selectedRole.systemDefault ? 'Системная' : 'Пользовательская'}
                  </span>
                </div>
              </div>

              <div className="role-details__permissions">
                <h4>Разрешения ({selectedRole.permissions.length})</h4>
                <div className="permissions-list">
                  {selectedRole.permissions.map((perm) => (
                    <div key={perm.code} className="permission-item">
                      <div className="permission-item__code">{perm.code}</div>
                      <div className="permission-item__description">{perm.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {showForm && (
        <RoleForm
          permissions={permissions}
          onClose={handleCloseForm}
          onSave={handleSaveRole}
        />
      )}
    </div>
  );
};

interface RoleFormProps {
  permissions: Permission[];
  onClose: () => void;
  onSave: () => void;
}

const RoleForm = ({ permissions, onClose, onSave }: RoleFormProps) => {
  const [formData, setFormData] = useState({
    name: '',
    label: '',
    description: '',
    permissionCodes: [] as string[],
  });
  const [saving, setSaving] = useState(false);

  const handlePermissionToggle = (code: string) => {
    if (formData.permissionCodes.includes(code)) {
      setFormData((prev) => ({
        ...prev,
        permissionCodes: prev.permissionCodes.filter((c) => c !== code),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        permissionCodes: [...prev.permissionCodes, code],
      }));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);

    try {
      const payload: CreateRolePayload = {
        name: formData.name,
        label: formData.label,
        description: formData.description || null,
        permissionCodes: formData.permissionCodes,
      };
      await createRole(payload);
      alert('Роль успешно создана!');
      onSave();
    } catch (error) {
      console.error('Failed to create role:', error);
      alert('Ошибка при создании роли');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Создать роль</h2>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="object-form">
          <div className="form-grid">
            <label className="form-field">
              <span className="form-label">Имя роли (код) *</span>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                required
                className="form-input"
                placeholder="например: manager"
                pattern="[a-z_]+"
                title="Только строчные буквы и подчеркивания"
              />
            </label>

            <label className="form-field">
              <span className="form-label">Отображаемое имя *</span>
              <input
                type="text"
                value={formData.label}
                onChange={(e) => setFormData((prev) => ({ ...prev, label: e.target.value }))}
                required
                className="form-input"
                placeholder="например: Менеджер"
              />
            </label>

            <label className="form-field form-field--full">
              <span className="form-label">Описание</span>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                className="form-input"
                rows={3}
                placeholder="Описание роли"
              />
            </label>

            <div className="form-field form-field--full">
              <span className="form-label">Разрешения *</span>
              <div className="role-checkboxes" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                {permissions.map((permission) => (
                  <label key={permission.code} className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={formData.permissionCodes.includes(permission.code)}
                      onChange={() => handlePermissionToggle(permission.code)}
                    />
                    <span>
                      <strong>{getPermissionLabel(permission.code)}</strong>
                      {permission.description && <span style={{ color: '#666', fontSize: '12px', marginLeft: '8px' }}>({permission.description})</span>}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
              Отменить
            </button>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Создание...' : 'Создать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

function getPermissionLabel(code: string): string {
  const labels: Record<string, string> = {
    'objects.create': 'Создание объектов',
    'objects.edit': 'Редактирование объектов',
    'objects.delete': 'Удаление объектов',
    'objects.view': 'Просмотр объектов',
    'admin.access': 'Доступ к админ-панели',
    'admin.users': 'Управление пользователями',
    'admin.roles': 'Управление ролями',
  };
  return labels[code] || code;
}
