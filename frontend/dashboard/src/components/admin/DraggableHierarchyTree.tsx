import { useState } from 'react';
import type { ProjectObject } from '../../types/domain';
import { reorderObjects, updateObjectFull } from '../../services/api';

interface DraggableHierarchyTreeProps {
  roots: ProjectObject[];
  selectedId?: string;
  onSelect: (objectId: string) => void;
  onReorder: () => void;
}

export const DraggableHierarchyTree = ({
  roots,
  selectedId,
  onSelect,
  onReorder,
}: DraggableHierarchyTreeProps) => {
  const [draggedItem, setDraggedItem] = useState<{
    id: string;
    parentId: string | null;
  } | null>(null);

  return (
    <div style={{ maxHeight: 480, overflowY: 'auto' }}>
      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>
        Иерархия объектов
        <span style={{ fontSize: 12, color: '#666', fontWeight: 400, marginLeft: 8 }}>
          (Перетащите для изменения порядка или уровня)
        </span>
      </div>
      <ul className="tree">
        {roots.map((node, index) => (
          <TreeNode
            key={node.id}
            node={node}
            index={index}
            selectedId={selectedId}
            onSelect={onSelect}
            depth={0}
            siblings={roots}
            parentId={null}
            onReorder={onReorder}
            draggedItem={draggedItem}
            setDraggedItem={setDraggedItem}
          />
        ))}
      </ul>
    </div>
  );
};

interface TreeNodeProps {
  node: ProjectObject;
  index: number;
  selectedId?: string;
  onSelect: (objectId: string) => void;
  depth: number;
  siblings: ProjectObject[];
  parentId: string | null;
  onReorder: () => void;
  draggedItem: { id: string; parentId: string | null } | null;
  setDraggedItem: (item: { id: string; parentId: string | null } | null) => void;
}

const TreeNode = ({ 
  node, 
  index, 
  selectedId, 
  onSelect, 
  depth, 
  siblings, 
  parentId,
  onReorder,
  draggedItem,
  setDraggedItem,
}: TreeNodeProps) => {
  const isSelected = node.id === selectedId;
  const [dragOver, setDragOver] = useState(false);
  const [dropPosition, setDropPosition] = useState<'before' | 'on' | 'after'>('on');

  const handleDragStart = (e: React.DragEvent) => {
    e.stopPropagation();
    setDraggedItem({
      id: node.id,
      parentId: node.parentId || null,
    });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', node.id);
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    setDragOver(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (!draggedItem || draggedItem.id === node.id) {
      return;
    }

    // Определяем позицию дропа на основе положения курсора
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const height = rect.height;

    if (y < height * 0.25) {
      setDropPosition('before');
    } else if (y > height * 0.75) {
      setDropPosition('after');
    } else {
      setDropPosition('on');
    }

    e.dataTransfer.dropEffect = 'move';
    setDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.stopPropagation();
    setDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(false);

    if (!draggedItem || draggedItem.id === node.id) {
      return;
    }

    try {
      // Сценарий 1: Перемещение ВНУТРЬ объекта (изменение родителя)
      if (dropPosition === 'on') {
        await updateObjectFull(draggedItem.id, {
          parentId: node.id,
          sortIndex: 0, // Ставим в начало списка детей
        });
        onReorder();
        return;
      }

      // Сценарий 2: Переупорядочивание на том же уровне (до или после)
      const sameParent = draggedItem.parentId === parentId;
      
      if (sameParent) {
        // Перемещаем в рамках одного уровня
        const draggedIndex = siblings.findIndex((s) => s.id === draggedItem.id);
        const targetIndex = dropPosition === 'before' ? index : index + 1;

        if (draggedIndex === -1) return;

        const reordered = [...siblings];
        const [removed] = reordered.splice(draggedIndex, 1);
        
        // Корректируем индекс вставки если удалили элемент раньше
        const insertIndex = draggedIndex < targetIndex ? targetIndex - 1 : targetIndex;
        reordered.splice(insertIndex, 0, removed);

        // Обновляем sort_index для всех
        const updates = reordered.map((obj, idx) => ({
          id: obj.id,
          sortIndex: idx,
        }));

        await reorderObjects(updates);
      } else {
        // Перемещаем между уровнями
        const targetIndex = dropPosition === 'before' ? index : index + 1;
        
        // Сначала меняем родителя
        await updateObjectFull(draggedItem.id, {
          parentId: parentId,
          sortIndex: targetIndex,
        });
        
        // Затем переупорядочиваем всех siblings на новом уровне
        // (это произойдет автоматически при перезагрузке)
      }
      
      onReorder();
    } catch (error) {
      console.error('Failed to move object:', error);
      alert('Ошибка при перемещении объекта');
    }
  };

  const isDragging = draggedItem?.id === node.id;
  const canDropHere = draggedItem && draggedItem.id !== node.id;

  return (
    <li style={{ opacity: isDragging ? 0.5 : 1 }}>
      <button
        type="button"
        className={`tree__node ${isSelected ? 'tree__node--active' : ''} ${
          dragOver && canDropHere ? `tree__node--drag-over-${dropPosition}` : ''
        }`}
        style={{ paddingLeft: depth * 16 + 12, cursor: 'grab' }}
        onClick={() => onSelect(node.id)}
        draggable
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <span className="tree__drag-handle">⋮⋮</span>
        <span className={`status-dot status-dot--${node.status}`} />
        <span>{node.name}</span>
        {node.displayNumber && (
          <span className="tree__display-number">{node.displayNumber}</span>
        )}
      </button>
      {node.children && node.children.length > 0 && (
        <ul>
          {node.children.map((child, childIndex) => (
            <TreeNode
              key={child.id}
              node={child}
              index={childIndex}
              selectedId={selectedId}
              onSelect={onSelect}
              depth={depth + 1}
              siblings={node.children || []}
              parentId={node.id}
              onReorder={onReorder}
              draggedItem={draggedItem}
              setDraggedItem={setDraggedItem}
            />
          ))}
        </ul>
      )}
    </li>
  );
};
