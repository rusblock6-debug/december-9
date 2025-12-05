import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  Node,
  ReactFlowProvider,
  MarkerType,
  ReactFlowInstance,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { Save, Plus, Edit2, Trash2, Eye, EyeOff, X, AlignLeft, AlignCenter, AlignRight, Filter, Undo2 } from 'lucide-react';
import * as Icons from 'lucide-react';

import { 
  fetchTaskRegistry, 
  fetchTaskRegistryFlat,
  fetchObjectsBatch,
  fetchSchemeById,
  updateScheme,
  uploadIcon,
  fetchIcons,
  IconItem,
  Scheme
} from '../../services/api';
import { TaskRegistryItem } from '../../types/domain';
import { SchemeNode } from '../scheme/SchemeNode';

// Custom local icons stored in public/assets/icons/
const AVAILABLE_ICONS = [
  'local:05', 'local:06', 'local:07', 'local:08', 'local:09', 'local:10',
  'local:11', 'local:12', 'local:15', 'local:16', 'local:17', 'local:18',
  'local:19', 'local:20', 'local:21', 'local:22', 'local:23', 'local:24',
  'local:25', 'local:26'
];

interface FlowEditorProps {
  schemeId: string;
  filterObjectId: string | null;
  filterLevel: number | null;
  schemes: any[];
  undoBufferSize?: number;
}

const FlowEditor = ({ schemeId, filterObjectId, filterLevel, schemes, undoBufferSize = 10 }: FlowEditorProps) => {
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [reactFlowInstance, setReactFlowInstance] = useState<ReactFlowInstance | null>(null);
  const [availableBlocks, setAvailableBlocks] = useState<TaskRegistryItem[]>([]);
  const [allRegistryItems, setAllRegistryItems] = useState<TaskRegistryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [customIcons, setCustomIcons] = useState<IconItem[]>([]);
  const [iconTab, setIconTab] = useState<'standard' | 'custom'>('standard');
  const [showColumnSettings, setShowColumnSettings] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Undo history
  const [history, setHistory] = useState<Array<{nodes: Node[], edges: Edge[]}>>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const isUndoing = useRef(false);

  const nodeTypes = useMemo(() => ({ default: SchemeNode }), []);

  const handleHeaderClick = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setSelectedChildId(null);
    setShowColumnSettings(true);
  }, []);

  const handleTaskClick = useCallback((nodeId: string, taskId: string) => {
    setSelectedNodeId(nodeId);
    setSelectedChildId(taskId);
    setShowColumnSettings(false);
  }, []);

  // Push current state to history
  const pushToHistory = useCallback((currentNodes: Node[], currentEdges: Edge[]) => {
    if (isUndoing.current) return;
    
    setHistory(prev => {
      // Trim future history if we're not at the end
      const newHistory = prev.slice(0, historyIndex + 1);
      // Add current state
      const cleanNodes = currentNodes.map(n => ({
        ...n,
        data: { ...n.data, onHeaderClick: undefined, onTaskClick: undefined }
      }));
      newHistory.push({ nodes: cleanNodes, edges: currentEdges });
      // Limit buffer size
      if (newHistory.length > undoBufferSize) {
        return newHistory.slice(-undoBufferSize);
      }
      return newHistory;
    });
    setHistoryIndex(prev => Math.min(prev + 1, undoBufferSize - 1));
  }, [historyIndex, undoBufferSize]);

  // Handle undo
  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    
    isUndoing.current = true;
    const newIndex = historyIndex - 1;
    const prevState = history[newIndex];
    
    if (prevState) {
      // Restore nodes with callbacks
      const restoredNodes = prevState.nodes.map(node => ({
        ...node,
        data: {
          ...node.data,
          isEditing: true,
          onHeaderClick: () => handleHeaderClick(node.id),
          onTaskClick: (taskId: string) => handleTaskClick(node.id, taskId),
        },
      }));
      setNodes(restoredNodes);
      setEdges(prevState.edges);
      setHistoryIndex(newIndex);
    }
    
    setTimeout(() => {
      isUndoing.current = false;
    }, 100);
  }, [historyIndex, history, setNodes, setEdges, handleHeaderClick, handleTaskClick]);

  useEffect(() => {
    fetchIcons().then(setCustomIcons).catch(console.error);
  }, []);

  // Track node drag end for history
  const onNodeDragStop = useCallback(() => {
    pushToHistory(nodes, edges);
  }, [nodes, edges, pushToHistory]);

  // Load scheme data when schemeId changes
  useEffect(() => {
    const loadScheme = async () => {
      if (!schemeId) return;
      setLoading(true);
      try {
        const scheme = await fetchSchemeById(schemeId);
        const savedNodes = scheme.nodes || [];
        const savedEdges = scheme.edges || [];
        
        // Collect IDs
        const nodeIds = savedNodes.map((n: any) => n.id);
        
        // Fetch only specific objects
        const objects = nodeIds.length > 0
          ? await fetchObjectsBatch(nodeIds)
          : [];
        
        const mergedNodes = savedNodes.map((node: any) => {
          const obj = objects.find(o => o.id === node.id);
          const total = obj?.taskCounts?.total || 0;
          const completed = obj?.taskCounts?.completed || 0;
          const pct = total > 0 ? (completed / total) * 100 : 0;

          return {
            ...node,
            type: 'default',
            zIndex: node.data?.zIndex ?? node.zIndex ?? undefined,
            data: {
              ...node.data,
              label: obj ? obj.name : node.data.label,
              identifier: obj ? obj.identifier : '',
              status: obj ? obj.status : node.data.status,
              completionPercentage: pct,
              children: obj ? obj.children : [],
              taskCounts: obj ? obj.taskCounts : undefined,
              childrenConfig: node.data.childrenConfig || {},
              columns: node.data.columns || 2,
              isEditing: true,
              onHeaderClick: () => handleHeaderClick(node.id),
              onTaskClick: (taskId: string) => handleTaskClick(node.id, taskId),
            },
            hidden: node.hidden || false,
          };
        });

        setNodes(mergedNodes);
        setEdges(savedEdges);
        
        // Initialize history with loaded state
        const cleanNodes = mergedNodes.map((n: Node) => ({
          ...n,
          data: { ...n.data, onHeaderClick: undefined, onTaskClick: undefined }
        }));
        setHistory([{ nodes: cleanNodes, edges: savedEdges }]);
        setHistoryIndex(0);
      } catch (err) {
        console.error("Failed to load scheme", err);
      } finally {
        setLoading(false);
      }
    };

    loadScheme();
  }, [schemeId, setNodes, setEdges, handleHeaderClick, handleTaskClick]);

  // Load all registry items once
  useEffect(() => {
    fetchTaskRegistryFlat().then(setAllRegistryItems).catch(console.error);
  }, []);

  // Filter blocks locally based on level and parent
  useEffect(() => {
    if (allRegistryItems.length === 0) return;

    let items: TaskRegistryItem[] = [];
    
    if (filterLevel !== null) {
      if (filterObjectId) {
        // Show children of specific parent at the target level
        items = allRegistryItems.filter(item => 
          item.type === 'object' && 
          item.parentId === filterObjectId &&
          item.level === filterLevel
        );
      } else {
        // Show all objects at the target level
        items = allRegistryItems.filter(item => 
          item.type === 'object' && 
          item.level === filterLevel
        );
      }
    } else {
      // No level selected - show root objects
      items = allRegistryItems.filter(item => item.type === 'object' && !item.parentId);
    }
    
    setAvailableBlocks(items);
  }, [filterObjectId, filterLevel, allRegistryItems]);

  const onConnect = useCallback(
    (params: Connection) => {
      setEdges((eds) => {
        const newEdges = addEdge({ ...params, type: 'smoothstep', markerEnd: { type: MarkerType.ArrowClosed } }, eds);
        // Schedule history push after state update
        setTimeout(() => pushToHistory(nodes, newEdges), 0);
        return newEdges;
      });
    },
    [setEdges, nodes, pushToHistory],
  );

  const onDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();

      if (!reactFlowWrapper.current || !reactFlowInstance) return;

      const reactFlowBounds = reactFlowWrapper.current.getBoundingClientRect();
      const type = event.dataTransfer.getData('application/reactflow/type');
      const id = event.dataTransfer.getData('application/reactflow/id');
      const label = event.dataTransfer.getData('application/reactflow/label');

      if (typeof type === 'undefined' || !type) return;

      const position = reactFlowInstance.project({
        x: event.clientX - reactFlowBounds.left,
        y: event.clientY - reactFlowBounds.top,
      });

      const block = availableBlocks.find(b => b.id === id);
      const total = block?.taskCounts?.total || 0;
      const completed = block?.taskCounts?.completed || 0;
      const pct = total > 0 ? (completed / total) * 100 : 0;

      const newNode: Node = {
        id,
        type: 'default',
        position,
        data: { 
          label,
          identifier: block?.identifier || '',
          status: block?.status || 'unknown',
          completionPercentage: pct,
          children: block?.children || [],
          taskCounts: block?.taskCounts,
          childrenConfig: {},
          columns: 2,
          isEditing: true,
          onHeaderClick: () => handleHeaderClick(id),
          onTaskClick: (taskId: string) => handleTaskClick(id, taskId),
        },
      };

      setNodes((nds) => {
        const newNodes = nds.concat(newNode);
        // Schedule history push after state update
        setTimeout(() => pushToHistory(newNodes, edges), 0);
        return newNodes;
      });
    },
    [reactFlowInstance, setNodes, availableBlocks, handleHeaderClick, handleTaskClick, edges, pushToHistory],
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateScheme(schemeId, {
        nodes: nodes,
        edges: edges,
      });
      alert('Схема сохранена!');
    } catch (err) {
      console.error("Failed to save", err);
      alert('Ошибка сохранения схемы');
    } finally {
      setSaving(false);
    }
  };

  const unplacedBlocks = useMemo(() => {
    const placedIds = new Set(nodes.map(n => n.id));
    return availableBlocks.filter(b => !placedIds.has(b.id));
  }, [nodes, availableBlocks]);

  const groupedBlocks = useMemo(() => {
    const objects = unplacedBlocks.filter(b => b.type === 'object');
    const tasks = unplacedBlocks.filter(b => b.type === 'task');
    return { objects, tasks };
  }, [unplacedBlocks]);

  const onDragStart = (event: React.DragEvent, block: TaskRegistryItem) => {
    event.dataTransfer.setData('application/reactflow/type', 'default');
    event.dataTransfer.setData('application/reactflow/id', block.id);
    event.dataTransfer.setData('application/reactflow/label', block.name);
    event.dataTransfer.effectAllowed = 'move';
  };

  const onNodeClick = useCallback((event: React.MouseEvent, node: Node) => {
    // Don't open settings on node click, only on header click
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null);
    setSelectedChildId(null);
    setShowColumnSettings(false);
  }, []);

  const updateNodeIcon = (iconName: string) => {
    if (!selectedChildId) return;
    
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          const newConfig = { ...(node.data.childrenConfig || {}) };
          if (!newConfig[selectedChildId]) newConfig[selectedChildId] = {};
          newConfig[selectedChildId].icon = iconName;
          return { ...node, data: { ...node.data, childrenConfig: newConfig } };
        }
        return node;
      })
    );
  };

  const updateNodeColumns = (columns: number | 'hidden') => {
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          return {
            ...node,
            data: { ...node.data, columns },
          };
        }
        return node;
      })
    );
  };

  const updateNodeAlign = (align: 'start' | 'center' | 'end') => {
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          return {
            ...node,
            data: { ...node.data, align },
          };
        }
        return node;
      })
    );
  };

  const updateNodeZIndex = (zIndex: number | undefined) => {
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          return {
            ...node,
            zIndex: zIndex,
            data: { ...node.data, zIndex },
          };
        }
        return node;
      })
    );
  };

  const toggleChildHidden = () => {
    if (!selectedChildId) return;
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          const newConfig = { ...(node.data.childrenConfig || {}) };
          if (!newConfig[selectedChildId]) newConfig[selectedChildId] = {};
          newConfig[selectedChildId].hidden = !newConfig[selectedChildId].hidden;
          return { ...node, data: { ...node.data, childrenConfig: newConfig } };
        }
        return node;
      })
    );
  };

  // Add/remove header icon for parent card (up to 5)
  const addHeaderIcon = (iconName: string) => {
    if (!selectedNodeId) return;
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          const currentIcons = node.data.headerIcons || [];
          if (currentIcons.length >= 5) return node;
          if (currentIcons.includes(iconName)) return node;
          return { ...node, data: { ...node.data, headerIcons: [...currentIcons, iconName] } };
        }
        return node;
      })
    );
  };

  const removeHeaderIcon = (index: number) => {
    if (!selectedNodeId) return;
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          const currentIcons = [...(node.data.headerIcons || [])];
          currentIcons.splice(index, 1);
          return { ...node, data: { ...node.data, headerIcons: currentIcons } };
        }
        return node;
      })
    );
  };

  // Set linked scheme for parent card
  const updateLinkedScheme = (schemeId: string | null) => {
    if (!selectedNodeId) return;
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          return { ...node, data: { ...node.data, linkedSchemeId: schemeId } };
        }
        return node;
      })
    );
  };

  // Add/remove extra icon for child card (up to 5)
  const addChildExtraIcon = (iconName: string) => {
    if (!selectedChildId || !selectedNodeId) return;
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          const newConfig = { ...(node.data.childrenConfig || {}) };
          if (!newConfig[selectedChildId]) newConfig[selectedChildId] = {};
          const currentIcons = newConfig[selectedChildId].extraIcons || [];
          if (currentIcons.length >= 5) return node;
          if (currentIcons.includes(iconName)) return node;
          newConfig[selectedChildId].extraIcons = [...currentIcons, iconName];
          return { ...node, data: { ...node.data, childrenConfig: newConfig } };
        }
        return node;
      })
    );
  };

  const removeChildExtraIcon = (index: number) => {
    if (!selectedChildId || !selectedNodeId) return;
    setNodes((nds) =>
      nds.map((node) => {
        if (node.id === selectedNodeId) {
          const newConfig = { ...(node.data.childrenConfig || {}) };
          if (!newConfig[selectedChildId]) return node;
          const currentIcons = [...(newConfig[selectedChildId].extraIcons || [])];
          currentIcons.splice(index, 1);
          newConfig[selectedChildId].extraIcons = currentIcons;
          return { ...node, data: { ...node.data, childrenConfig: newConfig } };
        }
        return node;
      })
    );
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    try {
      const newIcon = await uploadIcon(file);
      setCustomIcons(prev => [...prev, newIcon]);
      setIconTab('custom');
    } catch (error) {
      console.error("Failed to upload icon", error);
      alert("Не удалось загрузить иконку");
    }
  };

  if (loading) {
    return <div className="loading-msg">Загрузка схемы...</div>;
  }

  return (
    <div className="scheme-editor">
      <div className="scheme-sidebar">
        <h3>Available Blocks</h3>
        
        {groupedBlocks.objects.length > 0 && (
          <div className="blocks-group">
            <h4 className="group-title">Объекты</h4>
            <div className="blocks-list">
              {groupedBlocks.objects.map(block => (
                <div
                  key={block.id}
                  className="draggable-block"
                  onDragStart={(event) => onDragStart(event, block)}
                  draggable
                >
                  {block.name}
                </div>
              ))}
            </div>
          </div>
        )}
        
        {groupedBlocks.tasks.length > 0 && (
          <div className="blocks-group">
            <h4 className="group-title">Задачи</h4>
            <div className="blocks-list">
              {groupedBlocks.tasks.map(block => (
                <div
                  key={block.id}
                  className="draggable-block"
                  onDragStart={(event) => onDragStart(event, block)}
                  draggable
                >
                  {block.name}
                </div>
              ))}
            </div>
          </div>
        )}
        
        {unplacedBlocks.length === 0 && (
          <div className="empty-msg">All blocks placed</div>
        )}
      </div>
      
      <div className="scheme-canvas" ref={reactFlowWrapper}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onInit={setReactFlowInstance}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          onNodeDragStop={onNodeDragStop}
          nodeTypes={nodeTypes}
          defaultEdgeOptions={{
            type: 'smoothstep',
            markerEnd: { type: MarkerType.ArrowClosed },
            style: { strokeWidth: 2, stroke: '#94A3B8' }
          }}
          fitView
        >
          <Controls />
          <MiniMap />
          <Background gap={12} size={1} />
        </ReactFlow>
        
        <div className="flow-controls-overlay">
          <button 
            className="undo-btn" 
            onClick={handleUndo} 
            disabled={historyIndex <= 0}
            title="Отменить (Ctrl+Z)"
          >
            <Undo2 size={16} />
          </button>
          <button className="save-btn" onClick={handleSave} disabled={saving}>
            <Save size={16} />
            {saving ? 'Сохранение...' : 'Сохранить'}
          </button>
        </div>
        
        {showColumnSettings && selectedNodeId && !selectedChildId && (
          <div className="column-settings-panel">
            <div className="panel-content">
              <div className="panel-header">
                <h3>Настройка карточки</h3>
                <button className="close-btn" onClick={() => setShowColumnSettings(false)}><X size={16}/></button>
              </div>
              
              {/* Header Icons Section */}
              <div className="panel-section">
                <h4 className="section-title">Иконки заголовка (до 5)</h4>
                <div className="selected-icons-row">
                  {(nodes.find(n => n.id === selectedNodeId)?.data.headerIcons || []).map((icon: string, idx: number) => {
                    const IconComponent = (Icons as any)[icon];
                    const isCustom = icon.startsWith('custom:');
                    const isLocal = icon.startsWith('local:');
                    return (
                      <div key={idx} className="selected-icon-item">
                        {isLocal ? (
                          <img src={`/assets/icons/${icon.replace('local:', '')}.svg`} alt="" style={{ width: 18, height: 18 }} />
                        ) : isCustom ? (
                          <img src={icon.replace('custom:', '')} alt="" style={{ width: 18, height: 18 }} />
                        ) : IconComponent ? (
                          <IconComponent size={18} />
                        ) : null}
                        <button className="remove-icon-btn" onClick={() => removeHeaderIcon(idx)}>×</button>
                      </div>
                    );
                  })}
                  {(nodes.find(n => n.id === selectedNodeId)?.data.headerIcons || []).length < 5 && (
                    <span style={{ fontSize: 11, color: '#9CA3AF' }}>
                      +{5 - (nodes.find(n => n.id === selectedNodeId)?.data.headerIcons || []).length}
                    </span>
                  )}
                </div>
                <div className="mini-icon-grid">
                  {AVAILABLE_ICONS.map(iconName => {
                    const isLocal = iconName.startsWith('local:');
                    if (isLocal) {
                      const iconFile = iconName.replace('local:', '');
                      return (
                        <button key={iconName} className="mini-icon-btn" onClick={() => addHeaderIcon(iconName)} title={iconFile}>
                          <img src={`/assets/icons/${iconFile}.svg`} alt="" style={{ width: 16, height: 16 }} />
                        </button>
                      );
                    }
                    const Icon = (Icons as any)[iconName];
                    if (!Icon) return null;
                    return (
                      <button key={iconName} className="mini-icon-btn" onClick={() => addHeaderIcon(iconName)} title={iconName}>
                        <Icon size={16} />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Linked Scheme Section */}
              <div className="panel-section">
                <h4 className="section-title">Ссылка на схему</h4>
                <select 
                  className="scheme-link-select"
                  value={nodes.find(n => n.id === selectedNodeId)?.data.linkedSchemeId || ''}
                  onChange={(e) => updateLinkedScheme(e.target.value || null)}
                >
                  <option value="">— Не указана —</option>
                  {schemes.filter(s => s.id !== schemeId).map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              {/* Columns Section */}
              <div className="panel-section">
                <h4 className="section-title">Количество колонок</h4>
                <div className="column-grid">
                  <button 
                    className={`column-btn ${nodes.find(n => n.id === selectedNodeId)?.data.columns === 'hidden' ? 'active' : ''}`}
                    onClick={() => updateNodeColumns('hidden')}
                  >
                    <span className="column-num">0</span>
                    <span className="column-label">Скрыть</span>
                  </button>
                  {[1, 2, 3, 4, 5, 6].map(num => (
                    <button 
                      key={num}
                      className={`column-btn ${nodes.find(n => n.id === selectedNodeId)?.data.columns === num ? 'active' : ''}`}
                      onClick={() => updateNodeColumns(num)}
                    >
                      <span className="column-num">{num}</span>
                      <span className="column-label">{num === 1 ? 'колонка' : 'колонки'}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Alignment Section */}
              <div className="panel-section">
                <h4 className="section-title">Выравнивание</h4>
                <div className="align-controls" style={{ display: 'flex', gap: 4, background: '#F3F4F6', padding: 4, borderRadius: 6 }}>
                  <button 
                    className={`align-btn ${nodes.find(n => n.id === selectedNodeId)?.data.align === 'start' ? 'active' : ''}`}
                    onClick={() => updateNodeAlign('start')}
                    title="Слева"
                  >
                    <AlignLeft size={16} />
                  </button>
                  <button 
                    className={`align-btn ${!nodes.find(n => n.id === selectedNodeId)?.data.align || nodes.find(n => n.id === selectedNodeId)?.data.align === 'center' ? 'active' : ''}`}
                    onClick={() => updateNodeAlign('center')}
                    title="По центру"
                  >
                    <AlignCenter size={16} />
                  </button>
                  <button 
                    className={`align-btn ${nodes.find(n => n.id === selectedNodeId)?.data.align === 'end' ? 'active' : ''}`}
                    onClick={() => updateNodeAlign('end')}
                    title="Справа"
                  >
                    <AlignRight size={16} />
                  </button>
                </div>
              </div>

              {/* Z-Index Section */}
              <div className="panel-section">
                <h4 className="section-title">Слой (z-index)</h4>
                <div className="zindex-controls" style={{ display: 'flex', gap: 4, background: '#F3F4F6', padding: 4, borderRadius: 6 }}>
                  <button 
                    className={`align-btn ${nodes.find(n => n.id === selectedNodeId)?.data.zIndex === 1 ? 'active' : ''}`}
                    onClick={() => updateNodeZIndex(1)}
                    title="Позади (не поднимается при клике)"
                  >
                    <span style={{ fontSize: 11, fontWeight: 600 }}>Назад</span>
                  </button>
                  <button 
                    className={`align-btn ${!nodes.find(n => n.id === selectedNodeId)?.data.zIndex ? 'active' : ''}`}
                    onClick={() => updateNodeZIndex(undefined)}
                    title="Обычный слой"
                  >
                    <span style={{ fontSize: 11, fontWeight: 600 }}>Обычный</span>
                  </button>
                  <button 
                    className={`align-btn ${nodes.find(n => n.id === selectedNodeId)?.data.zIndex === 1000 ? 'active' : ''}`}
                    onClick={() => updateNodeZIndex(1000)}
                    title="Поверх всех"
                  >
                    <span style={{ fontSize: 11, fontWeight: 600 }}>Вперед</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {selectedNodeId && selectedChildId && (
          <div className="icon-panel-fixed">
            <div className="icon-panel">
              <div className="icon-selector-header">
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Настройка объекта</h3>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button 
                    className={`icon-action-btn ${nodes.find(n => n.id === selectedNodeId)?.data.childrenConfig?.[selectedChildId!]?.hidden ? 'active' : ''}`}
                    onClick={toggleChildHidden}
                    title={nodes.find(n => n.id === selectedNodeId)?.data.childrenConfig?.[selectedChildId!]?.hidden ? "Показать задачу" : "Скрыть задачу"}
                  >
                    {nodes.find(n => n.id === selectedNodeId)?.data.childrenConfig?.[selectedChildId!]?.hidden ? <EyeOff size={16}/> : <Eye size={16}/>}
                  </button>
                  <button className="close-icon-panel" onClick={() => setSelectedChildId(null)}><X size={14}/></button>
                </div>
              </div>

              {/* Main Icon Section */}
              <div className="panel-section" style={{ marginTop: 12 }}>
                <h4 className="section-title">Основная иконка</h4>
                <div className="tabs" style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                   <button 
                     className={`tab-btn ${iconTab === 'standard' ? 'active' : ''}`}
                     onClick={() => setIconTab('standard')}
                   >
                     Стандартные
                   </button>
                   <button 
                     className={`tab-btn ${iconTab === 'custom' ? 'active' : ''}`}
                     onClick={() => setIconTab('custom')}
                   >
                     Свои
                   </button>
                </div>
                
                {iconTab === 'custom' && (
                  <div className="upload-section" style={{ marginBottom: 8, display: 'flex', justifyContent: 'center' }}>
                    <button className="upload-btn" onClick={() => fileInputRef.current?.click()}>
                      + Загрузить иконку
                    </button>
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      style={{ display: 'none' }} 
                      accept="image/*"
                      onChange={handleFileUpload}
                    />
                  </div>
                )}

                <div className="icon-grid">
                  {iconTab === 'standard' ? (
                    AVAILABLE_ICONS.map(iconName => {
                      const isLocal = iconName.startsWith('local:');
                      if (isLocal) {
                        const iconFile = iconName.replace('local:', '');
                        return (
                          <button key={iconName} className="icon-btn" onClick={() => updateNodeIcon(iconName)} title={iconFile}>
                            <img src={`/assets/icons/${iconFile}.svg`} alt="" style={{ width: 20, height: 20 }} />
                          </button>
                        );
                      }
                      const Icon = (Icons as any)[iconName];
                      if (!Icon) return null;
                      return (
                        <button key={iconName} className="icon-btn" onClick={() => updateNodeIcon(iconName)} title={iconName}>
                          <Icon size={20} />
                        </button>
                      );
                    })
                  ) : (
                    customIcons.length > 0 ? customIcons.map(icon => (
                      <button 
                        key={icon.filename} 
                        className="icon-btn custom-icon-btn" 
                        onClick={() => updateNodeIcon(`custom:${icon.url}`)} 
                        title={icon.original_name}
                      >
                        <img src={icon.url} alt={icon.original_name} style={{ width: 20, height: 20, objectFit: 'contain' }} />
                      </button>
                    )) : <div style={{ gridColumn: '1/-1', textAlign: 'center', fontSize: 12, color: '#666' }}>Нет загруженных иконок</div>
                  )}
                </div>
              </div>

              {/* Extra Icons Section (up to 5) */}
              <div className="panel-section" style={{ marginTop: 16, borderTop: '1px solid #E5E7EB', paddingTop: 12 }}>
                <h4 className="section-title">Дополнительные иконки (до 5)</h4>
                <div className="selected-icons-row">
                  {(nodes.find(n => n.id === selectedNodeId)?.data.childrenConfig?.[selectedChildId!]?.extraIcons || []).map((icon: string, idx: number) => {
                    const IconComponent = (Icons as any)[icon];
                    const isCustom = icon.startsWith('custom:');
                    const isLocal = icon.startsWith('local:');
                    return (
                      <div key={idx} className="selected-icon-item">
                        {isLocal ? (
                          <img src={`/assets/icons/${icon.replace('local:', '')}.svg`} alt="" style={{ width: 16, height: 16 }} />
                        ) : isCustom ? (
                          <img src={icon.replace('custom:', '')} alt="" style={{ width: 16, height: 16 }} />
                        ) : IconComponent ? (
                          <IconComponent size={16} />
                        ) : null}
                        <button className="remove-icon-btn" onClick={() => removeChildExtraIcon(idx)}>×</button>
                      </div>
                    );
                  })}
                  {(nodes.find(n => n.id === selectedNodeId)?.data.childrenConfig?.[selectedChildId!]?.extraIcons || []).length < 5 && (
                    <span style={{ fontSize: 11, color: '#9CA3AF' }}>
                      Выберите ниже
                    </span>
                  )}
                </div>
                <div className="mini-icon-grid">
                  {AVAILABLE_ICONS.map(iconName => {
                    const isLocal = iconName.startsWith('local:');
                    if (isLocal) {
                      const iconFile = iconName.replace('local:', '');
                      return (
                        <button key={iconName} className="mini-icon-btn" onClick={() => addChildExtraIcon(iconName)} title={iconFile}>
                          <img src={`/assets/icons/${iconFile}.svg`} alt="" style={{ width: 16, height: 16 }} />
                        </button>
                      );
                    }
                    const Icon = (Icons as any)[iconName];
                    if (!Icon) return null;
                    return (
                      <button key={iconName} className="mini-icon-btn" onClick={() => addChildExtraIcon(iconName)} title={iconName}>
                        <Icon size={16} />
                      </button>
                    );
                  })}
                  {customIcons.slice(0, 6).map(icon => (
                    <button 
                      key={icon.filename} 
                      className="mini-icon-btn" 
                      onClick={() => addChildExtraIcon(`custom:${icon.url}`)} 
                      title={icon.original_name}
                    >
                      <img src={icon.url} alt="" style={{ width: 16, height: 16, objectFit: 'contain' }} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{`
        .scheme-editor {
          display: flex;
          height: 600px;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
          overflow: hidden;
        }
        .scheme-sidebar {
          width: 250px;
          background: #F9FAFB;
          border-right: 1px solid #E5E7EB;
          padding: 16px;
          overflow-y: auto;
          overflow-x: hidden;
        }
        .scheme-sidebar h3 {
          margin-top: 0;
          margin-bottom: 16px;
          font-size: 14px;
          font-weight: 600;
          color: #374151;
        }
        .blocks-group {
          margin-bottom: 16px;
        }
        .group-title {
          margin: 0 0 8px 0;
          font-size: 12px;
          font-weight: 600;
          color: #6B7280;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .blocks-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .draggable-block {
          padding: 8px 12px;
          background: white;
          border: 1px solid #D1D5DB;
          border-radius: 4px;
          cursor: grab;
          font-size: 13px;
          color: #1F2937;
          box-shadow: 0 1px 2px rgba(0,0,0,0.05);
        }
        .draggable-block:hover {
          border-color: #3B82F6;
          color: #3B82F6;
        }
        .empty-msg {
          font-size: 13px;
          color: #9CA3AF;
          font-style: italic;
        }
        .loading-msg {
          padding: 40px;
          text-align: center;
          color: #6B7280;
        }
        .scheme-canvas {
          flex: 1;
          position: relative;
        }
        .flow-controls-overlay {
          position: absolute;
          top: 10px;
          right: 10px;
          z-index: 5;
          pointer-events: none;
        }
        .flow-controls-overlay > * {
          pointer-events: auto;
        }
        .save-btn {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 16px;
          background: #3B82F6;
          color: white;
          border: none;
          border-radius: 6px;
          font-weight: 500;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .save-btn:hover {
          background: #2563EB;
        }
        .save-btn:disabled {
          background: #93C5FD;
          cursor: not-allowed;
        }
        .undo-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 36px;
          height: 36px;
          background: #6B7280;
          color: white;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          transition: background 0.2s;
        }
        .undo-btn:hover {
          background: #4B5563;
        }
        .undo-btn:disabled {
          background: #D1D5DB;
          cursor: not-allowed;
        }
        .icon-panel {
          background: white;
          padding: 12px;
          border-radius: 8px;
          box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
          border: 1px solid #E5E7EB;
          max-width: 320px;
        }
        .icon-selector-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
        }
        .tab-btn {
          background: none;
          border: none;
          padding: 4px 8px;
          font-size: 12px;
          font-weight: 600;
          color: #6B7280;
          cursor: pointer;
          border-radius: 4px;
        }
        .tab-btn.active {
          background: #EFF6FF;
          color: #3B82F6;
        }
        .upload-btn {
          width: 100%;
          padding: 6px;
          border: 1px dashed #D1D5DB;
          background: #F9FAFB;
          color: #4B5563;
          font-size: 12px;
          border-radius: 4px;
          cursor: pointer;
        }
        .upload-btn:hover {
          border-color: #3B82F6;
          color: #3B82F6;
        }
        .close-icon-panel {
          background: none;
          border: none;
          cursor: pointer;
          color: #9CA3AF;
          padding: 2px;
        }
        .close-icon-panel:hover {
          color: #EF4444;
        }
        .icon-panel-fixed {
          position: absolute;
          top: 50%;
          right: 16px;
          transform: translateY(-50%);
          z-index: 1000;
        }
        .icon-panel {
          background: white;
          border-radius: 12px;
          padding: 16px;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 5px 10px -5px rgba(0, 0, 0, 0.1);
          min-width: 280px;
        }
        .icon-selector-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
        }
        .tabs {
          display: flex;
          gap: 8px;
        }
        .tab-btn {
          padding: 6px 12px;
          border: 1px solid #E5E7EB;
          border-radius: 6px;
          background: white;
          cursor: pointer;
          font-size: 12px;
          font-weight: 500;
          color: #6B7280;
        }
        .tab-btn.active {
          background: #EFF6FF;
          border-color: #3B82F6;
          color: #3B82F6;
        }
        .close-icon-panel {
          background: none;
          border: none;
          cursor: pointer;
          color: #9CA3AF;
          padding: 2px;
        }
        .close-icon-panel:hover {
          color: #EF4444;
        }
        .icon-action-btn {
          background: none;
          border: 1px solid transparent;
          cursor: pointer;
          color: #6B7280;
          padding: 4px;
          border-radius: 4px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .icon-action-btn:hover {
          color: #374151;
          background: #F3F4F6;
        }
        .icon-action-btn.active {
          color: #EF4444;
          background: #FEF2F2;
        }
        .upload-btn {
          padding: 8px 16px;
          background: #3B82F6;
          color: white;
          border: none;
          border-radius: 6px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 500;
        }
        .upload-btn:hover {
          background: #2563EB;
        }
        .icon-grid {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          gap: 8px;
        }
        .icon-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
          border: 1px solid #E5E7EB;
          border-radius: 4px;
          background: #F9FAFB;
          cursor: pointer;
          color: #4B5563;
        }
        .icon-btn:hover {
          background: #EFF6FF;
          border-color: #BFDBFE;
          color: #2563EB;
        }
        .panel-section {
          margin-bottom: 12px;
        }
        .section-title {
          font-size: 11px;
          color: #6B7280;
          margin: 0 0 8px 0;
          text-transform: uppercase;
          font-weight: 600;
          letter-spacing: 0.5px;
        }
        .selected-icons-row {
          display: flex;
          gap: 6px;
          align-items: center;
          flex-wrap: wrap;
          margin-bottom: 8px;
          min-height: 28px;
          padding: 4px;
          background: #F9FAFB;
          border-radius: 6px;
        }
        .selected-icon-item {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          background: white;
          border: 1px solid #E5E7EB;
          border-radius: 4px;
          color: #4B5563;
        }
        .remove-icon-btn {
          position: absolute;
          top: -6px;
          right: -6px;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #EF4444;
          color: white;
          border: none;
          cursor: pointer;
          font-size: 10px;
          line-height: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          opacity: 0;
          transition: opacity 0.15s;
        }
        .selected-icon-item:hover .remove-icon-btn {
          opacity: 1;
        }
        .mini-icon-grid {
          display: grid;
          grid-template-columns: repeat(6, 1fr);
          gap: 4px;
        }
        .mini-icon-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          border: 1px solid #E5E7EB;
          border-radius: 4px;
          background: #F9FAFB;
          cursor: pointer;
          color: #6B7280;
          transition: all 0.15s;
        }
        .mini-icon-btn:hover {
          background: #EFF6FF;
          border-color: #BFDBFE;
          color: #3B82F6;
        }
        .scheme-link-select {
          width: 100%;
          padding: 8px 10px;
          border: 1px solid #D1D5DB;
          border-radius: 6px;
          font-size: 13px;
          background: white;
        }
        .scheme-link-select:focus {
          outline: none;
          border-color: #3B82F6;
          box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1);
        }
        .column-settings-panel {
          position: absolute;
          top: 50%;
          right: 16px;
          transform: translateY(-50%);
          z-index: 1000;
        }
        .panel-content {
          background: white;
          border-radius: 12px;
          padding: 16px;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 5px 10px -5px rgba(0, 0, 0, 0.1);
          min-width: 280px;
        }
        .panel-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 16px;
        }
        .panel-header h3 {
          margin: 0;
          font-size: 14px;
          font-weight: 600;
          color: #1F2937;
        }
        .close-btn {
          background: none;
          border: none;
          cursor: pointer;
          color: #9CA3AF;
          padding: 2px;
          display: flex;
          align-items: center;
        }
        .close-btn:hover {
          color: #EF4444;
        }
        .column-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 4px;
        }
        .column-btn {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 4px 2px;
          border: 1px solid #E5E7EB;
          border-radius: 4px;
          background: white;
          cursor: pointer;
          transition: all 0.2s;
        }
        .column-btn:hover {
          border-color: #BFDBFE;
          background: #F3F4F6;
        }
        .column-btn.active {
          border-color: #3B82F6;
          background: #EFF6FF;
        }
        .column-num {
          font-size: 12px;
          font-weight: 700;
          color: #1F2937;
          line-height: 1;
        }
        .column-btn.active .column-num {
          color: #3B82F6;
        }
        .column-label {
          font-size: 8px;
          color: #6B7280;
          font-weight: 500;
          line-height: 1;
        }
        .column-btn.active .column-label {
          color: #3B82F6;
        }
        .align-btn {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 6px;
          border: none;
          background: transparent;
          border-radius: 4px;
          cursor: pointer;
          color: #6B7280;
          transition: all 0.2s;
        }
        .align-btn:hover {
          background: rgba(0,0,0,0.05);
          color: #374151;
        }
        .align-btn.active {
          background: white;
          color: #3B82F6;
          box-shadow: 0 1px 2px rgba(0,0,0,0.1);
        }
      `}</style>
    </div>
  );
};

export const TechSchemeTab = () => {
  const [schemes, setSchemes] = useState<any[]>([]);
  const [selectedSchemeId, setSelectedSchemeId] = useState<string>("");
  const [filterLevel, setFilterLevel] = useState<number | null>(null);
  const [filterObjectId, setFilterObjectId] = useState<string | null>(null);
  const [allObjects, setAllObjects] = useState<TaskRegistryItem[]>([]);
  const [availableLevels, setAvailableLevels] = useState<number[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newSchemeName, setNewSchemeName] = useState("");
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameSchemeName, setRenameSchemeName] = useState("");
  const [undoBufferSize, setUndoBufferSize] = useState<number>(10);

  // Load schemes
  useEffect(() => {
    const loadSchemes = async () => {
      try {
        const { fetchSchemes } = await import('../../services/api');
        const data = await fetchSchemes();
        setSchemes(data);
        if (data.length > 0) {
          setSelectedSchemeId(data[0].id);
        }
      } catch (err) {
        console.error("Failed to load schemes", err);
      }
    };
    loadSchemes();
  }, []);

  // Load undo buffer size from settings
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const { fetchSurfaces } = await import('../../services/api');
        const surfaces = await fetchSurfaces();
        const defaultSurface = surfaces.find((s: any) => s.attributes?.isDefaultDashboard === true) || surfaces[0];
        if (defaultSurface?.attributes?.undoBufferSize) {
          setUndoBufferSize(defaultSurface.attributes.undoBufferSize);
        }
      } catch (err) {
        console.error("Failed to load settings", err);
      }
    };
    loadSettings();
  }, []);

  // Load all objects for filter (using flat registry)
  useEffect(() => {
    const loadObjects = async () => {
      try {
        const data = await fetchTaskRegistryFlat();
        // Only objects, not tasks
        const objects = data.filter(item => item.type === 'object');
        setAllObjects(objects);
        
        // Extract available levels
        const levels = [...new Set(objects.map(o => o.level))].sort((a, b) => a - b);
        setAvailableLevels(levels);
      } catch (err) {
        console.error("Failed to load objects", err);
      }
    };
    loadObjects();
  }, []);

  // Filter objects for parent selector (level - 1, to show parents of target level)
  const parentObjects = useMemo(() => {
    if (filterLevel === null || filterLevel <= 1) return [];
    // Show objects one level above the target level (these are potential parents)
    return allObjects.filter(obj => obj.level === filterLevel - 1);
  }, [allObjects, filterLevel]);

  const handleCreateScheme = async () => {
    if (!newSchemeName.trim()) {
      alert("Введите название схемы");
      return;
    }
    try {
      const { createScheme } = await import('../../services/api');
      const newScheme = await createScheme({ name: newSchemeName });
      setSchemes([...schemes, newScheme]);
      setSelectedSchemeId(newScheme.id);
      setNewSchemeName("");
      setShowCreateModal(false);
    } catch (err) {
      console.error("Failed to create scheme", err);
      alert("Ошибка создания схемы");
    }
  };

  const handleRenameScheme = async () => {
    if (!renameSchemeName.trim()) {
      alert("Введите новое название схемы");
      return;
    }
    try {
      const { updateScheme } = await import('../../services/api');
      const updated = await updateScheme(selectedSchemeId, { name: renameSchemeName });
      setSchemes(schemes.map(s => s.id === selectedSchemeId ? updated : s));
      setRenameSchemeName("");
      setShowRenameModal(false);
    } catch (err) {
      console.error("Failed to rename scheme", err);
      alert("Ошибка переименования схемы");
    }
  };

  const handleDeleteScheme = async () => {
    if (!confirm("Вы уверены, что хотите удалить эту схему?")) return;
    try {
      const { deleteScheme } = await import('../../services/api');
      await deleteScheme(selectedSchemeId);
      const newSchemes = schemes.filter(s => s.id !== selectedSchemeId);
      setSchemes(newSchemes);
      if (newSchemes.length > 0) {
        setSelectedSchemeId(newSchemes[0].id);
      } else {
        setSelectedSchemeId("");
      }
    } catch (err) {
      console.error("Failed to delete scheme", err);
      alert("Ошибка удаления схемы");
    }
  };

  return (
    <div className="tech-scheme-tab">
      <div className="tab-header">
        <h2>Конструктор технологической схемы</h2>
        <div className="header-controls">
          <button className="btn-create" onClick={() => setShowCreateModal(true)}>
            <Plus size={16} />
            Создать схему
          </button>
        </div>
      </div>

      {schemes.length > 0 ? (
        <>
          <div className="scheme-controls">
            <div className="control-group">
              <label>Схема:</label>
              <select 
                value={selectedSchemeId} 
                onChange={(e) => setSelectedSchemeId(e.target.value)}
                className="scheme-select"
              >
                {schemes.map(scheme => (
                  <option key={scheme.id} value={scheme.id}>{scheme.name}</option>
                ))}
              </select>
              <button 
                className="btn-icon" 
                onClick={() => {
                  setRenameSchemeName(schemes.find(s => s.id === selectedSchemeId)?.name || "");
                  setShowRenameModal(true);
                }}
                title="Переименовать схему"
              >
                <Edit2 size={16} />
              </button>
              <button 
                className="btn-icon btn-danger" 
                onClick={handleDeleteScheme}
                title="Удалить схему"
              >
                <Trash2 size={16} />
              </button>
            </div>

            <div className="control-group">
              <Filter size={16} style={{ color: '#6B7280' }} />
              <label>Уровень:</label>
              <select 
                value={filterLevel ?? ""} 
                onChange={(e) => {
                  const level = e.target.value ? parseInt(e.target.value) : null;
                  setFilterLevel(level);
                  setFilterObjectId(null); // Reset object when level changes
                }}
                className="level-select"
              >
                <option value="">Выберите уровень</option>
                {availableLevels.map(level => (
                  <option key={level} value={level}>Уровень {level}</option>
                ))}
              </select>
            </div>

            <div className="control-group">
              <label>Родитель:</label>
              <select 
                value={filterObjectId || ""} 
                onChange={(e) => setFilterObjectId(e.target.value || null)}
                className="filter-select"
                disabled={filterLevel === null || filterLevel <= 1}
              >
                <option value="">
                  {filterLevel === null 
                    ? 'Сначала выберите уровень' 
                    : filterLevel <= 1 
                      ? 'Корневые объекты' 
                      : 'Все родители уровня ' + (filterLevel - 1)}
                </option>
                {parentObjects.map(obj => (
                  <option key={obj.id} value={obj.id}>
                    {obj.identifier ? `${obj.identifier} ` : ''}{obj.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedSchemeId && (
            <ReactFlowProvider>
              <FlowEditor 
                schemeId={selectedSchemeId} 
                filterObjectId={filterObjectId}
                filterLevel={filterLevel}
                schemes={schemes}
                undoBufferSize={undoBufferSize}
              />
            </ReactFlowProvider>
          )}
        </>
      ) : (
        <div className="empty-state">
          <p>Нет созданных схем. Создайте первую схему, чтобы начать.</p>
          <button className="btn-create-large" onClick={() => setShowCreateModal(true)}>
            <Plus size={20} />
            Создать схему
          </button>
        </div>
      )}

      {showCreateModal && (
        <div className="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Создать новую схему</h3>
            <input 
              type="text" 
              placeholder="Название схемы"
              value={newSchemeName}
              onChange={(e) => setNewSchemeName(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleCreateScheme()}
              autoFocus
            />
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowCreateModal(false)}>
                Отмена
              </button>
              <button className="btn-primary" onClick={handleCreateScheme}>
                Создать
              </button>
            </div>
          </div>
        </div>
      )}

      {showRenameModal && (
        <div className="modal-overlay" onClick={() => setShowRenameModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h3>Переименовать схему</h3>
            <input 
              type="text" 
              placeholder="Новое название схемы"
              value={renameSchemeName}
              onChange={(e) => setRenameSchemeName(e.target.value)}
              onKeyPress={(e) => e.key === 'Enter' && handleRenameScheme()}
              autoFocus
            />
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setShowRenameModal(false)}>
                Отмена
              </button>
              <button className="btn-primary" onClick={handleRenameScheme}>
                Сохранить
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .tech-scheme-tab {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .tab-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .tab-header h2 {
          margin: 0;
          font-size: 20px;
        }
        .header-controls {
          display: flex;
          gap: 8px;
        }
        .btn-create {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 8px 16px;
          background: #3B82F6;
          color: white;
          border: none;
          border-radius: 6px;
          font-weight: 500;
          cursor: pointer;
        }
        .btn-create:hover {
          background: #2563EB;
        }
        .scheme-controls {
          display: flex;
          gap: 24px;
          align-items: center;
          padding: 12px 16px;
          background: #F9FAFB;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
        }
        .control-group {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .control-group label {
          font-size: 14px;
          font-weight: 500;
          color: #374151;
        }
        .scheme-select, .filter-select, .level-select {
          padding: 8px 12px;
          border: 1px solid #D1D5DB;
          border-radius: 6px;
          font-size: 14px;
          min-width: 200px;
        }
        .level-select {
          min-width: 150px;
        }
        .filter-select {
          max-width: 350px;
        }
        .filter-select:disabled {
          background: #F3F4F6;
          color: #9CA3AF;
          cursor: not-allowed;
        }
        .btn-icon {
          padding: 8px;
          background: white;
          border: 1px solid #D1D5DB;
          border-radius: 6px;
          cursor: pointer;
          display: flex;
          align-items: center;
          color: #6B7280;
        }
        .btn-icon:hover {
          background: #F3F4F6;
          border-color: #9CA3AF;
        }
        .btn-icon.btn-danger:hover {
          background: #FEE2E2;
          border-color: #FCA5A5;
          color: #DC2626;
        }
        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 60px;
          text-align: center;
          color: #6B7280;
        }
        .btn-create-large {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 12px 24px;
          background: #3B82F6;
          color: white;
          border: none;
          border-radius: 8px;
          font-weight: 500;
          font-size: 16px;
          cursor: pointer;
          margin-top: 16px;
        }
        .btn-create-large:hover {
          background: #2563EB;
        }
        .modal-overlay {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(0, 0, 0, 0.5);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
        }
        .modal-content {
          background: white;
          padding: 24px;
          border-radius: 12px;
          box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
          min-width: 400px;
        }
        .modal-content h3 {
          margin: 0 0 16px 0;
          font-size: 18px;
          font-weight: 600;
        }
        .modal-content input {
          width: 100%;
          padding: 10px 12px;
          border: 1px solid #D1D5DB;
          border-radius: 6px;
          font-size: 14px;
          margin-bottom: 16px;
          box-sizing: border-box;
        }
        .modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 8px;
        }
        .btn-secondary {
          padding: 8px 16px;
          background: #F3F4F6;
          color: #374151;
          border: 1px solid #D1D5DB;
          border-radius: 6px;
          cursor: pointer;
        }
        .btn-secondary:hover {
          background: #E5E7EB;
        }
        .btn-primary {
          padding: 8px 16px;
          background: #3B82F6;
          color: white;
          border: none;
          border-radius: 6px;
          cursor: pointer;
        }
        .btn-primary:hover {
          background: #2563EB;
        }
      `}</style>
    </div>
  );
};
