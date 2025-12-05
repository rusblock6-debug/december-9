import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import ReactFlow, {
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  ReactFlowProvider,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { fetchObjectsBatch, fetchSchemeById } from '../services/api';
import { SchemeNode } from '../components/scheme/SchemeNode';

interface SchemeViewerProps {
  schemeId: string;
}

const SchemeViewer = ({ schemeId }: SchemeViewerProps) => {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const navigate = useNavigate();
  const [currentSchemeId, setCurrentSchemeId] = useState(schemeId);

  const nodeTypes = useMemo(() => ({ default: SchemeNode }), []);

  // Handle navigation to linked scheme
  const handleSchemeLink = useCallback((linkedSchemeId: string) => {
    setCurrentSchemeId(linkedSchemeId);
  }, []);

  useEffect(() => {
    const loadData = async () => {
      if (!currentSchemeId) return;
      try {
        // Load the scheme
        const scheme = await fetchSchemeById(currentSchemeId);
        const savedNodes = scheme.nodes || [];
        const savedEdges = scheme.edges || [];

        // Collect IDs from nodes
        const nodeIds = savedNodes.map((n: any) => n.id);
        
        // Fetch specific objects with stats
        const objects = nodeIds.length > 0 
          ? await fetchObjectsBatch(nodeIds)
          : [];

        // Merge saved nodes with current data
        const mergedNodes = savedNodes.map((node: any) => {
          const obj = objects.find(o => o.id === node.id);
          
          if (!obj) {
            // Object no longer exists, return node with stale data
            return {
              ...node,
              type: 'default',
              zIndex: node.data?.zIndex ?? node.zIndex ?? undefined,
              data: {
                ...node.data,
                isEditing: false,
                onSchemeLink: handleSchemeLink,
              },
              draggable: false,
              connectable: false,
            };
          }

          const total = obj.taskCounts?.total || 0;
          const completed = obj.taskCounts?.completed || 0;
          const pct = total > 0 ? (completed / total) * 100 : 0;

          return {
            ...node,
            type: 'default',
            zIndex: node.data?.zIndex ?? node.zIndex ?? undefined,
            data: {
              ...node.data,
              label: obj.name,
              identifier: obj.identifier,
              status: obj.status,
              taskCounts: obj.taskCounts,
              completionPercentage: pct,
              children: obj.children || [],
              childrenConfig: node.data.childrenConfig || {},
              isEditing: false,
              onHeaderClick: () => navigate(`/tasks?parentId=${node.id}`),
              onTaskClick: (childId: string) => navigate(`/tasks?parentId=${childId}`),
              onSchemeLink: handleSchemeLink,
            },
            draggable: false,
            connectable: false,
          };
        });

        setNodes(mergedNodes);
        setEdges(savedEdges.map((e: any) => ({ 
          ...e, 
          animated: true, 
          style: { stroke: '#9CA3AF' } 
        })));
      } catch (err) {
        console.error('Failed to load scheme:', err);
      }
    };
    loadData();
  }, [currentSchemeId, setNodes, setEdges, handleSchemeLink]);

  return (
     <div className="scheme-viewer" style={{ 
       height: 'calc(100vh - 140px)', 
       border: '1px solid #E5E7EB', 
       borderRadius: '8px', 
       background: 'white' 
     }}>
       <ReactFlow
         nodes={nodes}
         edges={edges}
         onNodesChange={onNodesChange}
         onEdgesChange={onEdgesChange}
         nodeTypes={nodeTypes}
         fitView
         attributionPosition="bottom-right"
       >
         <Background color="#E5E7EB" gap={20} size={1} />
         <Controls />
       </ReactFlow>
     </div>
  );
};

export const TechSchemePage = () => {
  const [selectedSchemeId, setSelectedSchemeId] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
     const loadDefaultScheme = async () => {
       try {
         // Try to get default scheme from dashboard config
         const { data: surfaces } = await axios.get('/api/maps/levels');
         // Find the default dashboard surface (with isDefaultDashboard: true), fallback to first
         const defaultSurface = surfaces.find((s: any) => s.attributes?.isDefaultDashboard === true) || surfaces[0];
         const defaultSchemeId = defaultSurface?.attributes?.defaultSchemeId || 
                                 defaultSurface?.attributes?.defaultSchemeObjectId; // Backward compatibility
         
         if (defaultSchemeId) {
           setSelectedSchemeId(defaultSchemeId);
         }
       } catch(e) { 
         console.error('Failed to load default scheme:', e); 
       } finally {
         setLoading(false);
       }
     };
     loadDefaultScheme();
  }, []);

  return (
    <div className="tech-scheme-page">
      <div className="page-header">
        <h1>Технологическая схема</h1>
      </div>
      {loading ? (
        <div className="loading-msg">Загрузка схемы...</div>
      ) : selectedSchemeId ? (
        <ReactFlowProvider>
           <SchemeViewer schemeId={selectedSchemeId} />
        </ReactFlowProvider>
      ) : (
        <div className="empty-msg">
          Схема не настроена. Выберите схему по умолчанию в настройках системы.
        </div>
      )}
      <style>{`
        .tech-scheme-page {
           padding: 24px;
           height: 100%;
           display: flex;
           flex-direction: column;
        }
        .page-header {
           margin-bottom: 16px;
        }
        .page-header h1 {
           font-size: 24px;
           font-weight: 600;
           color: #111827;
           margin: 0;
        }
        .loading-msg, .empty-msg {
          padding: 40px;
          text-align: center;
          color: #6B7280;
          font-size: 14px;
        }
        .empty-msg {
          background: #F9FAFB;
          border: 1px dashed #D1D5DB;
          border-radius: 8px;
        }
      `}</style>
    </div>
  );
};
