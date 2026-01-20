class AutomataVisualizer {
    constructor(containerId, automataData) {
        this.container = document.getElementById(containerId);
        this.data = automataData;
        this.stateRadius = 30;
        this.padding = 80;
        this.arrowSize = 10;
    }

    render() {
        const positions = this.calculatePositions();
        const svg = this.createSVG(positions);
        this.container.innerHTML = '';
        this.container.appendChild(svg);
    }

    calculatePositions() {
        const states = this.data.states;
        const transitions = this.data.transitions;
        const startState = this.data.startState;
        
        if (states.length === 0) {
            return { positions: new Map(), width: 200, height: 200 };
        }
        
        // Build adjacency list
        const adjacency = new Map();
        states.forEach(s => adjacency.set(s.id, []));
        transitions.forEach(t => {
            if (t.from !== t.to && adjacency.has(t.from)) {
                adjacency.get(t.from).push(t.to);
            }
        });
        
        // BFS to assign layers
        const layers = new Map();
        const visited = new Set();
        const queue = [startState];
        visited.add(startState);
        layers.set(startState, 0);
        
        while (queue.length > 0) {
            const current = queue.shift();
            const currentLayer = layers.get(current);
            const neighbors = adjacency.get(current) || [];
            
            for (const neighbor of neighbors) {
                if (!visited.has(neighbor)) {
                    visited.add(neighbor);
                    layers.set(neighbor, currentLayer + 1);
                    queue.push(neighbor);
                }
            }
        }
        
        // Add any unvisited states
        states.forEach(s => {
            if (!visited.has(s.id)) {
                layers.set(s.id, 0);
            }
        });
        
        // Group states by layer
        const layerGroups = new Map();
        layers.forEach((layer, stateId) => {
            if (!layerGroups.has(layer)) {
                layerGroups.set(layer, []);
            }
            layerGroups.get(layer).push(stateId);
        });
        
        // Sort each layer by state ID for consistency
        layerGroups.forEach((stateIds, layer) => {
            stateIds.sort((a, b) => a - b);
        });
        
        // Calculate positions
        const positions = new Map();
        const layerSpacing = 160;
        const stateSpacing = 100;
        const topPadding = 100; // Extra space for self-loops at top
        
        const numLayers = Math.max(...layerGroups.keys()) + 1;
        
        layerGroups.forEach((stateIds, layer) => {
            const numInLayer = stateIds.length;
            const layerHeight = (numInLayer - 1) * stateSpacing;
            const startY = topPadding + 80;
            
            stateIds.forEach((stateId, idx) => {
                const x = this.padding + 60 + layer * layerSpacing;
                // Center states vertically within their layer
                const y = startY + idx * stateSpacing - (layerHeight / 2) + 80;
                
                const state = states.find(s => s.id === stateId);
                positions.set(stateId, { x, y, state });
            });
        });
        
        // Calculate dimensions
        let maxX = 0, maxY = 0, minY = Infinity;
        positions.forEach(pos => {
            maxX = Math.max(maxX, pos.x);
            maxY = Math.max(maxY, pos.y);
            minY = Math.min(minY, pos.y);
        });
        
        // Shift all positions down if any are too close to top
        if (minY < topPadding) {
            const shift = topPadding - minY + 20;
            positions.forEach(pos => {
                pos.y += shift;
            });
            maxY += shift;
        }
        
        const width = Math.max(maxX + this.padding + 60, 400);
        const height = Math.max(maxY + this.padding + 60, 300);
        
        return { positions, width, height };
    }

    createSVG(layoutData) {
        const { positions, width, height } = layoutData;
        
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', width);
        svg.setAttribute('height', height);
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
        
        // Add defs for arrow markers
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        defs.innerHTML = `
            <marker id="arrowhead-${this.container.id}" markerWidth="10" markerHeight="7" 
                    refX="9" refY="3.5" orient="auto" fill="#555">
                <polygon points="0 0, 10 3.5, 0 7" />
            </marker>
            <marker id="arrowhead-self-${this.container.id}" markerWidth="10" markerHeight="7" 
                    refX="9" refY="3.5" orient="auto" fill="#555">
                <polygon points="0 0, 10 3.5, 0 7" />
            </marker>
        `;
        svg.appendChild(defs);
        
        // Draw transitions first (so they're behind states)
        const transitionGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        transitionGroup.setAttribute('class', 'transitions');
        
        // Group transitions by from-to pair to handle multiple symbols
        const transitionMap = new Map();
        this.data.transitions.forEach(t => {
            const key = `${t.from}-${t.to}`;
            if (!transitionMap.has(key)) {
                transitionMap.set(key, []);
            }
            transitionMap.get(key).push(t.symbol);
        });
        
        // First, identify all bidirectional pairs
        const bidirectionalPairs = new Set();
        transitionMap.forEach((symbols, key) => {
            const [fromId, toId] = key.split('-').map(Number);
            if (fromId !== toId) {
                const reverseKey = `${toId}-${fromId}`;
                if (transitionMap.has(reverseKey)) {
                    // Mark both directions as bidirectional
                    const pairKey = Math.min(fromId, toId) + '-' + Math.max(fromId, toId);
                    bidirectionalPairs.add(pairKey);
                }
            }
        });
        
        transitionMap.forEach((symbols, key) => {
            const [fromId, toId] = key.split('-').map(Number);
            const label = symbols.join(', ');
            
            const fromPos = positions.get(fromId);
            const toPos = positions.get(toId);
            
            if (fromPos && toPos) {
                if (fromId === toId) {
                    // Self-loop
                    this.drawSelfLoop(transitionGroup, fromPos, label);
                } else {
                    // Check if this is part of a bidirectional pair
                    const pairKey = Math.min(fromId, toId) + '-' + Math.max(fromId, toId);
                    const isBidirectional = bidirectionalPairs.has(pairKey);
                    
                    // Determine curve direction
                    let curveDir = 0;
                    
                    // Check if this is a backward arrow (going from right to left)
                    const isBackward = fromPos.x > toPos.x;
                    
                    // Check if this arrow needs to skip over intermediate states
                    const distance = Math.abs(fromPos.x - toPos.x);
                    const isLongArrow = distance > 180; // More than one state width
                    
                    if (isBidirectional) {
                        // Bidirectional: one curves up, one curves down
                        curveDir = (fromId < toId) ? 1 : -1;
                    } else if (isBackward && isLongArrow) {
                        // Long backward arrows curve down to avoid crossing other elements
                        curveDir = -1;
                    }
                    
                    this.drawTransition(transitionGroup, fromPos, toPos, label, curveDir);
                }
            }
        });
        
        svg.appendChild(transitionGroup);
        
        // Draw start arrow
        const startPos = positions.get(this.data.startState);
        if (startPos) {
            this.drawStartArrow(svg, startPos);
        }
        
        // Draw states
        const stateGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        stateGroup.setAttribute('class', 'states');
        
        this.data.states.forEach(state => {
            const pos = positions.get(state.id);
            if (pos) {
                this.drawState(stateGroup, pos, state);
            }
        });
        
        svg.appendChild(stateGroup);
        
        return svg;
    }

    drawState(parent, pos, state) {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        
        // Main circle
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', pos.x);
        circle.setAttribute('cy', pos.y);
        circle.setAttribute('r', this.stateRadius);
        circle.setAttribute('class', 'state-circle');
        circle.setAttribute('fill', state.isStart ? '#e3f2fd' : '#fff');
        circle.setAttribute('stroke', state.isAccepting ? '#4caf50' : '#333');
        circle.setAttribute('stroke-width', '2');
        g.appendChild(circle);
        
        // Double circle for accepting states
        if (state.isAccepting) {
            const innerCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            innerCircle.setAttribute('cx', pos.x);
            innerCircle.setAttribute('cy', pos.y);
            innerCircle.setAttribute('r', this.stateRadius - 5);
            innerCircle.setAttribute('fill', 'none');
            innerCircle.setAttribute('stroke', '#4caf50');
            innerCircle.setAttribute('stroke-width', '2');
            g.appendChild(innerCircle);
        }
        
        // State label
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', pos.x);
        text.setAttribute('y', pos.y);
        text.setAttribute('class', 'state-label');
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('dominant-baseline', 'central');
        text.setAttribute('font-family', 'Segoe UI, sans-serif');
        text.setAttribute('font-size', '14');
        text.setAttribute('font-weight', 'bold');
        text.setAttribute('fill', '#333');
        text.textContent = state.label;
        g.appendChild(text);
        
        parent.appendChild(g);
    }

    drawTransition(parent, fromPos, toPos, label, curveDirection = 0) {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        
        // Calculate the vector from source to target
        const dx = toPos.x - fromPos.x;
        const dy = toPos.y - fromPos.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Normalized direction vector
        const nx = dx / distance;
        const ny = dy / distance;
        
        let path;
        let labelX, labelY;
        
        if (curveDirection !== 0) {
            // Curved path when there are bidirectional transitions
            // ALWAYS curve based on screen coordinates: +1 = curve toward top (negative Y), -1 = curve toward bottom (positive Y)
            const curveAmount = 60; // pixels to offset the control point
            
            // Midpoint between states
            const midX = (fromPos.x + toPos.x) / 2;
            const midY = (fromPos.y + toPos.y) / 2;
            
            // For horizontal-ish lines, curve vertically (up or down)
            // For vertical-ish lines, curve horizontally (left or right)
            // Use screen coordinates: negative Y = up, positive Y = down
            let ctrlX, ctrlY;
            
            if (Math.abs(dx) > Math.abs(dy)) {
                // More horizontal - curve vertically
                ctrlX = midX;
                ctrlY = midY - curveAmount * curveDirection; // negative = up on screen
            } else {
                // More vertical - curve horizontally  
                ctrlX = midX + curveAmount * curveDirection;
                ctrlY = midY;
            }
            
            // Calculate start point on circle edge pointing toward control point
            const startToCtrlX = ctrlX - fromPos.x;
            const startToCtrlY = ctrlY - fromPos.y;
            const startToCtrlDist = Math.sqrt(startToCtrlX * startToCtrlX + startToCtrlY * startToCtrlY);
            const startX = fromPos.x + this.stateRadius * (startToCtrlX / startToCtrlDist);
            const startY = fromPos.y + this.stateRadius * (startToCtrlY / startToCtrlDist);
            
            // Calculate end point on circle edge coming from control point
            const ctrlToEndX = toPos.x - ctrlX;
            const ctrlToEndY = toPos.y - ctrlY;
            const ctrlToEndDist = Math.sqrt(ctrlToEndX * ctrlToEndX + ctrlToEndY * ctrlToEndY);
            const endX = toPos.x - this.stateRadius * (ctrlToEndX / ctrlToEndDist);
            const endY = toPos.y - this.stateRadius * (ctrlToEndY / ctrlToEndDist);
            
            path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', `M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`);
            
            // Label positioned near control point
            if (Math.abs(dx) > Math.abs(dy)) {
                labelX = ctrlX;
                labelY = ctrlY + (curveDirection > 0 ? -12 : 12);
            } else {
                labelX = ctrlX + (curveDirection > 0 ? 12 : -12);
                labelY = ctrlY;
            }
        } else {
            // Straight line - perpendicular offset for label
            const perpX = -ny;
            const perpY = nx;
            
            const startX = fromPos.x + this.stateRadius * nx;
            const startY = fromPos.y + this.stateRadius * ny;
            const endX = toPos.x - this.stateRadius * nx;
            const endY = toPos.y - this.stateRadius * ny;
            
            path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', `M ${startX} ${startY} L ${endX} ${endY}`);
            
            // Label at midpoint, offset above the line
            labelX = (startX + endX) / 2 + perpX * 15;
            labelY = (startY + endY) / 2 + perpY * 15;
        }
        
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', '#555');
        path.setAttribute('stroke-width', '2');
        path.setAttribute('marker-end', `url(#arrowhead-${this.container.id})`);
        g.appendChild(path);
        
        // Label background (white fill, no border)
        const labelBg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        const textWidth = label.length * 9 + 6;
        labelBg.setAttribute('x', labelX - textWidth / 2);
        labelBg.setAttribute('y', labelY - 8);
        labelBg.setAttribute('width', textWidth);
        labelBg.setAttribute('height', 16);
        labelBg.setAttribute('fill', '#fff');
        g.appendChild(labelBg);
        
        // Label text
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', labelX);
        text.setAttribute('y', labelY);
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('dominant-baseline', 'central');
        text.setAttribute('font-family', 'Consolas, monospace');
        text.setAttribute('font-size', '14');
        text.setAttribute('fill', '#333');
        text.textContent = label;
        g.appendChild(text);
        
        parent.appendChild(g);
    }

    drawSelfLoop(parent, pos, label) {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        
        // Self-loop as a symmetric arc above the state, perfectly centered
        const loopHeight = 45;
        
        // Start and end angles - symmetric around top (90 degrees = -PI/2)
        const spreadAngle = 35 * Math.PI / 180; // How far from vertical
        
        // Start point (left side, where arrow leaves the state)
        const startAngle = -Math.PI/2 - spreadAngle;
        const startX = pos.x + this.stateRadius * Math.cos(startAngle);
        const startY = pos.y + this.stateRadius * Math.sin(startAngle);
        
        // End point (right side, where arrow enters the state)
        const endAngle = -Math.PI/2 + spreadAngle;
        const endX = pos.x + this.stateRadius * Math.cos(endAngle);
        const endY = pos.y + this.stateRadius * Math.sin(endAngle);
        
        // Control points for symmetric bezier curve - centered above state
        const topY = pos.y - this.stateRadius - loopHeight;
        const ctrlSpread = 25;
        const ctrlX1 = pos.x - ctrlSpread;
        const ctrlY1 = topY;
        const ctrlX2 = pos.x + ctrlSpread;
        const ctrlY2 = topY;
        
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', `M ${startX} ${startY} C ${ctrlX1} ${ctrlY1}, ${ctrlX2} ${ctrlY2}, ${endX} ${endY}`);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', '#555');
        path.setAttribute('stroke-width', '2');
        path.setAttribute('marker-end', `url(#arrowhead-self-${this.container.id})`);
        g.appendChild(path);
        
        // Label at top of loop - centered, white background, NO border
        const labelX = pos.x;
        const labelY = topY - 8;
        
        // White background rectangle (no stroke/border)
        const labelBg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        const textWidth = label.length * 10 + 8;
        labelBg.setAttribute('x', labelX - textWidth / 2);
        labelBg.setAttribute('y', labelY - 10);
        labelBg.setAttribute('width', textWidth);
        labelBg.setAttribute('height', 20);
        labelBg.setAttribute('fill', '#fff');
        g.appendChild(labelBg);
        
        // Label text
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', labelX);
        text.setAttribute('y', labelY);
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('dominant-baseline', 'central');
        text.setAttribute('font-family', 'Consolas, monospace');
        text.setAttribute('font-size', '14');
        text.setAttribute('fill', '#333');
        text.textContent = label;
        g.appendChild(text);
        
        parent.appendChild(g);
    }

    drawStartArrow(svg, startPos) {
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        
        const arrowLength = 40;
        const startX = startPos.x - this.stateRadius - arrowLength;
        const startY = startPos.y;
        const endX = startPos.x - this.stateRadius;
        const endY = startPos.y;
        
        // Arrow line
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        line.setAttribute('d', `M ${startX} ${startY} L ${endX} ${endY}`);
        line.setAttribute('class', 'start-arrow');
        line.setAttribute('fill', 'none');
        line.setAttribute('stroke', '#555');
        line.setAttribute('stroke-width', '2');
        line.setAttribute('marker-end', `url(#arrowhead-${this.container.id})`);
        g.appendChild(line);
        
        // "Start" label
        const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        text.setAttribute('x', startX - 5);
        text.setAttribute('y', startY);
        text.setAttribute('text-anchor', 'end');
        text.setAttribute('dominant-baseline', 'central');
        text.setAttribute('font-family', 'Segoe UI, sans-serif');
        text.setAttribute('font-size', '12');
        text.setAttribute('fill', '#666');
        text.textContent = 'start';
        g.appendChild(text);
        
        svg.appendChild(g);
    }
}

function generateTransitionTable(automataData, isNFA = false) {
    const { states, transitions, alphabet } = automataData;
    
    // Sort states by ID for proper ordering in table
    const sortedStates = [...states].sort((a, b) => a.id - b.id);
    
    // Build transition map
    const transitionMap = new Map();
    sortedStates.forEach(s => {
        transitionMap.set(s.id, new Map());
        alphabet.forEach(sym => {
            transitionMap.get(s.id).set(sym, isNFA ? [] : null);
        });
        if (isNFA) {
            transitionMap.get(s.id).set('ε', []);
        }
    });
    
    transitions.forEach(t => {
        const stateMap = transitionMap.get(t.from);
        if (stateMap) {
            if (isNFA) {
                stateMap.get(t.symbol).push(t.to);
            } else {
                stateMap.set(t.symbol, t.to);
            }
        }
    });
    
    // Generate HTML table
    const symbols = isNFA ? [...alphabet, 'ε'] : alphabet;
    
    let html = '<table class="transition-table">';
    html += '<thead><tr><th>State</th>';
    symbols.forEach(sym => {
        html += `<th>${sym}</th>`;
    });
    html += '</tr></thead><tbody>';
    
    sortedStates.forEach(state => {
        const startIndicator = state.isStart ? '<span class="state-indicator start-indicator">→</span>' : '';
        const acceptIndicator = state.isAccepting ? '<span class="state-indicator accept-indicator">*</span>' : '';
        
        html += `<tr><td>${startIndicator}${acceptIndicator}${state.label}</td>`;
        
        symbols.forEach(sym => {
            const targets = transitionMap.get(state.id).get(sym);
            let cellContent = '';
            
            if (isNFA) {
                if (targets && targets.length > 0) {
                    const targetLabels = targets.map(id => {
                        const s = states.find(st => st.id === id);
                        return s ? s.label : id;
                    });
                    cellContent = `{${targetLabels.join(', ')}}`;
                } else {
                    cellContent = '∅';
                }
            } else {
                if (targets !== null) {
                    const targetState = states.find(s => s.id === targets);
                    cellContent = targetState ? targetState.label : targets;
                } else {
                    cellContent = '-';
                }
            }
            
            html += `<td>${cellContent}</td>`;
        });
        
        html += '</tr>';
    });
    
    html += '</tbody></table>';
    return html;
}