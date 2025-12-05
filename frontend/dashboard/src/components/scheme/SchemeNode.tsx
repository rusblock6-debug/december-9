import { memo, useMemo } from 'react';
import { Handle, Position, NodeProps, NodeResizer } from 'reactflow';
import * as Icons from 'lucide-react';
import { Activity, AlertTriangle, CheckCircle2, Clock, PlayCircle } from 'lucide-react';

const StatusIcon = ({ status, isDeviation }: { status: string, isDeviation?: boolean }) => {
  // Отклонение имеет приоритет
  if (isDeviation) {
    return <AlertTriangle size={16} color="#EF4444" />;
  }
  
  switch (status) {
    case 'completed': 
    case 'COMPLETED': 
      return <CheckCircle2 size={16} color="#10B981" />;
    case 'in_progress': 
    case 'IN_PROGRESS':
      return <PlayCircle size={16} color="#3B82F6" />;
    case 'insufficient_data':
    case 'INSUFFICIENT_DATA':
      return <Clock size={16} color="#F97316" />;
    default: 
      // Empty circle for not_started
      return (
        <div style={{
          width: 16,
          height: 16,
          borderRadius: '50%',
          border: '2px solid #D1D5DB',
          background: 'white'
        }} />
      );
  }
};

const NodeIcon = ({ name, size = 16, noMargin = false }: { name?: string; size?: number; noMargin?: boolean }) => {
  if (!name) return null;
  
  const marginStyle = noMargin ? {} : { marginRight: 6 };
  
  // Local icons stored in public/assets/icons/
  if (name.startsWith('local:')) {
    const iconName = name.replace('local:', '');
    return <img src={`/assets/icons/${iconName}.svg`} alt="icon" style={{ width: size, height: size, ...marginStyle, objectFit: 'contain' }} />;
  }
  
  // Custom uploaded icons (full URL)
  if (name.startsWith('custom:')) {
    const url = name.replace('custom:', '');
    return <img src={url} alt="icon" style={{ width: size, height: size, ...marginStyle, objectFit: 'contain' }} />;
  }

  // Lucide-react icons (fallback)
  const Icon = (Icons as any)[name];
  if (!Icon) return null;
  return <div style={{ ...marginStyle, display: 'flex', alignItems: 'center' }}><Icon size={size} /></div>;
};

const handleStyle = {
  width: 14,
  height: 14,
  background: '#fff',
  border: '2px solid #9CA3AF',
  zIndex: 10,
};

export const SchemeNode = memo(({ data, selected }: NodeProps) => {
  const children = data.children || [];
  const isContainer = children.length > 0;
  const childrenConfig = data.childrenConfig || {};
  
  const statusColor = 
    data.isDeviation ? '#EF4444' :  // Отклонение имеет приоритет
    data.status === 'completed' ? '#10B981' :
    data.status === 'in_progress' ? '#3B82F6' : 
    data.status === 'insufficient_data' ? '#F97316' :
    '#9CA3AF';

  // Use object's own taskCounts (includes all descendant tasks)
  const { inProgressTasks, deviationTasks, totalTasks, completedTasks } = useMemo(() => {
    const tc = data.taskCounts;
    if (tc) {
      return {
        inProgressTasks: tc.inProgress || 0,
        deviationTasks: tc.deviation || 0,
        totalTasks: tc.total || 0,
        completedTasks: tc.completed || 0
      };
    }
    // Fallback: count from children statuses if no taskCounts
    let progress = 0;
    let deviation = 0;
    let completed = 0;
    children.forEach((child: any) => {
      if (child.status === 'in_progress' || child.status === 'IN_PROGRESS') progress++;
      if (child.status === 'deviation' || child.status === 'DEVIATION') deviation++;
      if (child.status === 'completed' || child.status === 'COMPLETED') completed++;
    });
    return { inProgressTasks: progress, deviationTasks: deviation, totalTasks: children.length, completedTasks: completed };
  }, [data.taskCounts, children]);
  
  // Check if all tasks are completed
  const isAllCompleted = totalTasks > 0 && totalTasks === completedTasks;
  
  // Stats: in progress / deviation (matching task registry display) OR checkmark if all completed
  const statsText = isAllCompleted ? (
    <CheckCircle2 size={24} color="#10B981" />
  ) : (
    <span style={{ display: 'flex', gap: 4, alignItems: 'baseline', fontSize: 16, fontWeight: 600 }}>
      <span style={{ color: '#374151' }}>{inProgressTasks}</span>
      <span style={{ opacity: 0.5, fontSize: 14 }}>/</span>
      <span style={{ color: deviationTasks > 0 ? '#EF4444' : '#10B981' }}>
        {deviationTasks}
      </span>
    </span>
  );

  // Display number or code for the badge
  const displayNumber = data.displayNumber || data.identifier || '';
  const displayLabel = data.label || '';

  if (isContainer) {
    const columns = data.columns || 2;
    const showTasks = columns !== 'hidden';
    const align = data.align || 'center';
    
    return (
      <div className="scheme-node-container" style={{ height: '100%' }}>
        {data.isEditing && (
          <NodeResizer 
            color="#3B82F6" 
            isVisible={selected} 
            minWidth={300} 
            minHeight={100} 
            handleStyle={{ width: 12, height: 12, borderRadius: '50%' }}
            lineStyle={{ borderStyle: 'dashed', borderWidth: 2 }}
          />
        )}
        <Handle type="target" position={Position.Left} style={handleStyle} />
        
        <div 
          className="node-header-container"
          onClick={(e) => {
            if (data.onHeaderClick) data.onHeaderClick();
          }}
          style={{ cursor: 'pointer' }}
        >
           <div className="header-left">
             {displayNumber && <span className="header-badge">{displayNumber}</span>}
             <span className="header-title">{displayLabel}</span>
             {/* До 5 иконок после названия */}
             {data.headerIcons && data.headerIcons.length > 0 && (
               <div className="header-icons">
                 {data.headerIcons.slice(0, 5).map((icon: string, i: number) => (
                   <NodeIcon key={i} name={icon} size={18} noMargin />
                 ))}
               </div>
             )}
           </div>
           <div className="header-right">
             {/* Ссылка на другую схему */}
             {data.linkedSchemeId && (
               <button 
                 className="detail-link"
                 onClick={(e) => {
                   e.stopPropagation();
                   if (data.onSchemeLink) data.onSchemeLink(data.linkedSchemeId);
                 }}
               >
                 Детализация →
               </button>
             )}
             {statsText}
           </div>
        </div>
        
        {showTasks && (
          <div 
            className="node-body-list" 
            style={{ 
              gridTemplateColumns: `repeat(${columns}, 240px)`,
              justifyContent: align,
              height: 'calc(100% - 34px)', // Subtract header height approx
              alignContent: 'start'
            }}
          >
            {children.map((child: any) => {
              const childConfig = childrenConfig[child.id] || {};
              const iconName = childConfig.icon || 'Box'; 
              const isHidden = childConfig.hidden;

              if (isHidden && !data.isEditing) return null;
              
              const tc = child.taskCounts;
              const childTotal = tc?.total || 0;
              const childCompleted = tc?.completed || 0;
              const childDeviation = tc?.deviation || 0;
              const childInProgress = tc?.inProgress || 0;
              
              // Determine what to show:
              // 1. Green checkmark - ALL tasks completed (total > 0 AND total == completed)
              // 2. Empty circle - NO tasks started (total == 0 OR all pending)
              // 3. Stats (inProgress / deviation) - anything in between
              
              let childStatusDisplay: React.ReactNode;
              
              if (tc && childTotal > 0) {
                // Has task counts
                const allCompleted = childTotal === childCompleted;
                const noneStarted = childCompleted === 0 && childInProgress === 0 && childDeviation === 0;
                
                if (allCompleted) {
                  // All tasks completed - show green checkmark
                  childStatusDisplay = <CheckCircle2 size={16} color="#10B981" />;
                } else if (noneStarted) {
                  // No tasks started - show empty circle
                  childStatusDisplay = (
                    <div style={{
                      width: 16,
                      height: 16,
                      borderRadius: '50%',
                      border: '2px solid #D1D5DB',
                      background: 'white'
                    }} />
                  );
                } else {
                  // Some in progress - show stats (inProgress / deviation to match registry)
                  childStatusDisplay = (
                    <span style={{ 
                      display: 'flex', 
                      gap: 3, 
                      alignItems: 'baseline',
                      fontSize: 13, 
                      fontWeight: 600 
                    }}>
                      <span style={{ color: '#374151' }}>{childInProgress}</span>
                      <span style={{ opacity: 0.4, fontSize: 11 }}>/</span>
                      <span style={{ color: childDeviation > 0 ? '#EF4444' : '#10B981' }}>
                        {childDeviation}
                      </span>
                    </span>
                  );
                }
              } else {
                // No taskCounts (leaf task) - use status icon
                childStatusDisplay = <StatusIcon status={child.status} />;
              }

              const childId = child.identifier || '';
              const childName = child.name || '';

              // Extra icons for child (up to 5)
              const extraIcons = childConfig.extraIcons || [];

              return (
                <div 
                  key={child.id} 
                  className="list-item"
                  onClick={(e) => {
                    if (data.onTaskClick) data.onTaskClick(child.id);
                  }}
                  style={{  
                    cursor: 'pointer', 
                    opacity: isHidden ? 0.5 : 1, 
                    textDecoration: isHidden ? 'line-through' : 'none' 
                  }}
                >
                   {/* Main icon on the left */}
                   <div className="item-main-icon">
                     <NodeIcon name={iconName} size={28} noMargin />
                   </div>
                   {/* Content area to the right */}
                   <div className="item-content">
                     {/* Top row: extra icons + stats */}
                     <div className="item-top-row">
                       <div className="item-extra-icons">
                         {extraIcons.slice(0, 5).map((icon: string, i: number) => (
                           <NodeIcon key={i} name={icon} size={16} noMargin />
                         ))}
                       </div>
                       <div className="item-status">
                         {childStatusDisplay}
                       </div>
                     </div>
                     {/* Code row */}
                     <div className="item-id">{childId}</div>
                     {/* Name row */}
                     <div className="item-name">{childName}</div>
                   </div>
                </div>
              );
            })}
          </div>
        )}

        <Handle type="source" position={Position.Right} style={handleStyle} />
        
        <style>{`
          .scheme-node-container {
            background: transparent;
            width: fit-content;
            min-width: 100%;
            min-height: 100%;
            font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
            box-shadow: 0 4px 12px -2px rgba(0, 0, 0, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.04);
            border-radius: 12px;
            display: flex;
            flex-direction: column;
          }
          .node-header-container {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 12px 16px;
            background: #F9FAFB;
            border: 1px solid #E5E7EB;
            border-bottom: none;
            border-top-left-radius: 12px;
            border-top-right-radius: 12px;
            color: #111827;
            box-sizing: border-box;
            flex-shrink: 0;
            gap: 16px;
          }
          .header-left {
            display: flex;
            align-items: center;
            gap: 12px;
            overflow: hidden;
            min-width: 0;
            text-align: left;
          }
          .header-badge {
            background: #6B7280;
            color: white;
            padding: 4px 10px;
            border-radius: 6px;
            font-size: 13px;
            font-weight: 700;
            flex-shrink: 0;
            min-width: 24px;
            text-align: center;
          }
          .header-title {
            font-size: 16px;
            font-weight: 600;
            color: #111827;
            white-space: normal;
            word-wrap: break-word;
            text-align: left;
          }
          .header-icons {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
            color: #6B7280;
          }
          .header-right {
            flex-shrink: 0;
            display: flex;
            align-items: center;
            gap: 12px;
          }
          .detail-link {
            background: none;
            border: none;
            color: #F97316;
            font-size: 13px;
            font-weight: 600;
            cursor: pointer;
            padding: 4px 8px;
            border-radius: 4px;
            transition: background 0.15s;
          }
          .detail-link:hover {
            background: rgba(249, 115, 22, 0.1);
          }
          .node-body-list {
             display: grid;
             gap: 8px;
             padding: 16px;
             background: white;
             border: 1px solid #E5E7EB;
             border-top: none;
             border-bottom-left-radius: 12px;
             border-bottom-right-radius: 12px;
             width: 100%;
             box-sizing: border-box;
          }
          .list-item {
            display: flex;
            flex-direction: row;
            padding: 10px 12px;
            border-radius: 8px;
            background: #F9FAFB;
            border: 1px solid #E5E7EB;
            width: 240px;
            transition: all 0.15s ease;
            gap: 10px;
            align-items: flex-start;
          }
          .item-main-icon {
            flex-shrink: 0;
            color: #9CA3AF;
            display: flex;
            align-items: flex-start;
            padding-top: 2px;
          }
          .item-content {
            flex: 1;
            display: flex;
            flex-direction: column;
            gap: 2px;
            min-width: 0;
          }
          .item-top-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            width: 100%;
            min-height: 20px;
          }
          .item-extra-icons {
            display: flex;
            align-items: center;
            gap: 4px;
            color: #6B7280;
          }
          .list-item:hover {
            background: #F3F4F6;
            border-color: #D1D5DB;
            transform: translateY(-1px);
            box-shadow: 0 2px 4px rgba(0,0,0,0.04);
          }
          .item-id {
            font-size: 11px;
            color: #6B7280;
            font-weight: 600;
            letter-spacing: 0.01em;
            text-align: left;
          }
          .item-name {
            font-size: 13px;
            color: #374151;
            white-space: normal;
            font-weight: 500;
            line-height: 1.35;
            word-wrap: break-word;
            text-align: left;
          }
          .item-status {
            flex-shrink: 0;
            display: flex;
            align-items: center;
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="scheme-node">
      {data.isEditing && (
        <NodeResizer 
          color="#3B82F6" 
          isVisible={selected} 
          minWidth={180} 
          minHeight={60} 
          handleStyle={{ width: 12, height: 12, borderRadius: '50%' }}
          lineStyle={{ borderStyle: 'dashed', borderWidth: 2 }}
        />
      )}
      <Handle type="target" position={Position.Left} style={handleStyle} />
      <div className="node-content">
        <div className="node-header" style={{ borderLeft: `4px solid ${statusColor}` }}>
           <div className="node-title-wrapper" style={{ display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
             <NodeIcon name={data.icon} />
             <div className="node-title">{data.label}</div>
           </div>
           <div className="node-status-icon">
             <StatusIcon status={data.status} />
           </div>
        </div>
        <div className="node-stats">
           <div className="stat-row">
             <span>Выполнено:</span>
             <span>{data.completionPercentage?.toFixed(0)}%</span>
           </div>
        </div>
      </div>
      <Handle type="source" position={Position.Right} style={handleStyle} />
      
      <style>{`
        .scheme-node {
          background: white;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
          min-width: 180px;
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
          overflow: hidden;
          cursor: pointer;
          transition: transform 0.1s, box-shadow 0.1s;
        }
        .scheme-node:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
        }
        .node-content {
          padding: 0;
        }
        .node-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 10px 12px;
          background: #F9FAFB;
          border-bottom: 1px solid #E5E7EB;
        }
        .node-title {
          font-size: 14px;
          font-weight: 600;
          color: #111827;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 120px;
        }
        .node-stats {
          padding: 10px 12px;
          font-size: 12px;
          color: #6B7280;
        }
        .stat-row {
          display: flex;
          justify-content: space-between;
        }
      `}</style>
    </div>
  );
});
