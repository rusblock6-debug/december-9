import { useEffect, useState, FormEvent, useMemo } from 'react';

import {
  fetchUsers,
  createUser,
  updateUser,
  deleteUser,
  fetchRoles,
  type User,
  type CreateUserPayload,
  type UpdateUserPayload,
  type Role,
} from '../../services/api';

export const UsersTab = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingUser, setEditingUser] = useState<User | undefined>();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [usersData, rolesData] = await Promise.all([fetchUsers(), fetchRoles()]);
      setUsers(usersData);
      setRoles(rolesData);
    } catch (error) {
      console.error('Failed to load data:', error);
      alert('Ошибка при загрузке данных');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (user: User) => {
    setEditingUser(user);
    setShowForm(true);
  };

  const handleCreate = () => {
    setEditingUser(undefined);
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditingUser(undefined);
  };

  const handleSaveUser = async () => {
    await loadData();
    handleCloseForm();
  };

  const handleDelete = async (userId: string) => {
    if (!window.confirm('Вы уверены, что хотите удалить этого пользователя?')) {
      return;
    }

    try {
      await deleteUser(userId);
      await loadData();
      alert('Пользователь успешно удален');
    } catch (error) {
      console.error('Failed to delete user:', error);
      alert('Ошибка при удалении пользователя');
    }
  };

  return (
    <div className="users-tab">
      <div className="users-tab__header">
        <h2>Управление пользователями</h2>
        <button type="button" className="btn btn--primary" onClick={handleCreate}>
          + Добавить пользователя
        </button>
      </div>

      {loading ? (
        <div className="empty-state">Загрузка...</div>
      ) : (
        <div className="users-table-container card">
          <table className="users-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Имя</th>
                <th>Роли</th>
                <th>Статус</th>
                <th>Дата создания</th>
                <th>Действия</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.email}</td>
                  <td>{user.fullName || '—'}</td>
                  <td>
                    <div className="role-badges">
                      {user.roles.map((role) => (
                        <span key={role} className={`role-badge role-badge--${role}`}>
                          {getRoleLabel(role, roles)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <span className={`status-badge ${user.isActive ? 'status-badge--active' : 'status-badge--inactive'}`}>
                      {user.isActive ? 'Активен' : 'Неактивен'}
                    </span>
                  </td>
                  <td>{new Date(user.createdAt).toLocaleDateString('ru-RU')}</td>
                  <td>
                    <button
                      type="button"
                      className="table-btn table-btn--edit"
                      onClick={() => handleEdit(user)}
                      style={{ marginRight: '8px' }}
                    >
                      Редактировать
                    </button>
                    <button
                      type="button"
                      className="btn btn--reject"
                      onClick={() => handleDelete(user.id)}
                      style={{ fontSize: '12px', padding: '6px 12px' }}
                    >
                      Удалить
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {users.length === 0 && (
            <div className="empty-state">
              <p>Нет пользователей</p>
            </div>
          )}
        </div>
      )}

      {showForm && (
        <UserForm
          user={editingUser}
          roles={roles}
          onClose={handleCloseForm}
          onSave={handleSaveUser}
        />
      )}
    </div>
  );
};

interface UserFormProps {
  user?: User;
  roles: Role[];
  onClose: () => void;
  onSave: () => void;
}

const UserForm = ({ user, roles, onClose, onSave }: UserFormProps) => {
  const [formData, setFormData] = useState({
    email: user?.email ?? '',
    fullName: user?.fullName ?? '',
    password: '',
    isActive: user?.isActive ?? true,
    roleNames: user?.roles ?? [],
  });
  const [saving, setSaving] = useState(false);

  const handleRoleToggle = (roleName: string) => {
    if (formData.roleNames.includes(roleName)) {
      setFormData((prev) => ({ ...prev, roleNames: prev.roleNames.filter((r) => r !== roleName) }));
    } else {
      setFormData((prev) => ({ ...prev, roleNames: [...prev.roleNames, roleName] }));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);

    try {
      if (user) {
        // Update existing user
        const payload: UpdateUserPayload = {
          email: formData.email,
          fullName: formData.fullName || null,
          isActive: formData.isActive,
          roleNames: formData.roleNames,
        };
        if (formData.password) {
          payload.password = formData.password;
        }
        await updateUser(user.id, payload);
        alert('Пользователь успешно обновлен!');
      } else {
        // Create new user
        const payload: CreateUserPayload = {
          email: formData.email,
          fullName: formData.fullName || null,
          password: formData.password,
          isActive: formData.isActive,
          roleNames: formData.roleNames,
        };
        await createUser(payload);
        alert('Пользователь успешно создан!');
      }
      onSave();
    } catch (error) {
      console.error('Failed to save user:', error);
      alert('Ошибка при сохранении пользователя');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{user ? 'Редактировать пользователя' : 'Создать пользователя'}</h2>
          <button type="button" className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="object-form">
          <div className="form-grid">
            <label className="form-field">
              <span className="form-label">Email *</span>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                required
                className="form-input"
              />
            </label>

            <label className="form-field">
              <span className="form-label">Полное имя</span>
              <input
                type="text"
                value={formData.fullName}
                onChange={(e) => setFormData((prev) => ({ ...prev, fullName: e.target.value }))}
                className="form-input"
              />
            </label>

            <label className="form-field form-field--full">
              <span className="form-label">Пароль {user ? '' : '*'}</span>
              <input
                type="password"
                value={formData.password}
                onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
                required={!user}
                className="form-input"
                placeholder={user ? 'Оставьте пустым для сохранения текущего' : ''}
              />
            </label>

            <div className="form-field form-field--full">
              <span className="form-label">Роли *</span>
              <div className="role-checkboxes">
                {roles.map((role) => (
                  <label key={role.name} className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={formData.roleNames.includes(role.name)}
                      onChange={() => handleRoleToggle(role.name)}
                    />
                    <span>{role.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <label className="form-field form-field--full">
              <div className="checkbox-label">
                <input
                  type="checkbox"
                  checked={formData.isActive}
                  onChange={(e) => setFormData((prev) => ({ ...prev, isActive: e.target.checked }))}
                />
                <span>Пользователь активен</span>
              </div>
            </label>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving}>
              Отменить
            </button>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Сохранение...' : user ? 'Сохранить' : 'Создать'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

function getRoleLabel(roleName: string, roles: Role[]): string {
  const role = roles.find((r) => r.name === roleName);
  return role?.label || roleName;
}

