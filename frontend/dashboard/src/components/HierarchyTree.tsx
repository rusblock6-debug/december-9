import type { ProjectObject } from '../types/domain';

interface HierarchyTreeProps {
  roots: ProjectObject[];
  selectedId?: string;
  onSelect: (objectId: string) => void;
}

export const HierarchyTree = ({ roots, selectedId, onSelect }: HierarchyTreeProps) => (
  <div className="card" style={{ maxHeight: 480, overflowY: 'auto' }}>
    <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>Иерархия объектов</div>
    <ul className="tree">
      {roots.map((node) => (
        <TreeNode key={node.id} node={node} selectedId={selectedId} onSelect={onSelect} depth={0} />
      ))}
    </ul>
  </div>
);

interface TreeNodeProps {
  node: ProjectObject;
  selectedId?: string;
  onSelect: (objectId: string) => void;
  depth: number;
}

const TreeNode = ({ node, selectedId, onSelect, depth }: TreeNodeProps) => {
  const isSelected = node.id === selectedId;
  return (
    <li>
      <button
        type="button"
        className={`tree__node ${isSelected ? 'tree__node--active' : ''}`}
        style={{ paddingLeft: depth * 16 + 12 }}
        onClick={() => onSelect(node.id)}
      >
        <span className={`status-dot status-dot--${node.status}`} />
        <span>{node.name}</span>
      </button>
      {node.children && node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <TreeNode
              key={child.id}
              node={child}
              selectedId={selectedId}
              onSelect={onSelect}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

