const EPSILON = 'ε';

class NFAState {
    constructor(id) {
        this.id = id;
        this.transitions = new Map();
        this.isAccepting = false;
    }

    addTransition(symbol, state) {
        if (!this.transitions.has(symbol)) {
            this.transitions.set(symbol, new Set());
        }
        this.transitions.get(symbol).add(state);
    }

    getTransitions(symbol) {
        return this.transitions.get(symbol) || new Set();
    }
}

class NFA {
    constructor(start, accept) {
        this.start = start;
        this.accept = accept;
        this.states = new Set();
        this.alphabet = new Set();
    }

    collectStates() {
        this.states.clear();
        const visited = new Set();
        const stack = [this.start];
        
        while (stack.length > 0) {
            const state = stack.pop();
            if (visited.has(state.id)) continue;
            visited.add(state.id);
            this.states.add(state);
            
            for (const [symbol, targets] of state.transitions) {
                if (symbol !== EPSILON) {
                    this.alphabet.add(symbol);
                }
                for (const target of targets) {
                    if (!visited.has(target.id)) {
                        stack.push(target);
                    }
                }
            }
        }
        
        return this;
    }

    epsilonClosure(states) {
        const closure = new Set();
        const stack = [...states];
        
        while (stack.length > 0) {
            const state = stack.pop();
            if (closure.has(state)) continue;
            closure.add(state);
            
            const epsilonTransitions = state.getTransitions(EPSILON);
            for (const target of epsilonTransitions) {
                if (!closure.has(target)) {
                    stack.push(target);
                }
            }
        }
        
        return closure;
    }

    move(states, symbol) {
        const result = new Set();
        for (const state of states) {
            const targets = state.getTransitions(symbol);
            for (const target of targets) {
                result.add(target);
            }
        }
        return result;
    }
}

// Thompson's Construction
class ThompsonConstruction {
    constructor() {
        this.stateCounter = 0;
    }

    createState() {
        return new NFAState(this.stateCounter++);
    }

    build(ast) {
        this.stateCounter = 0;
        const nfa = this.construct(ast);
        nfa.accept.isAccepting = true;
        nfa.collectStates();
        
        // Renumber states in BFS order from start
        this.renumberStates(nfa);
        
        return nfa;
    }
    
    renumberStates(nfa) {
        const visited = new Set();
        const order = [];
        const queue = [nfa.start];
        visited.add(nfa.start);
        
        // BFS traversal - prioritize non-epsilon transitions
        while (queue.length > 0) {
            const state = queue.shift();
            order.push(state);
            
            // Get all target states, sorted: non-epsilon first, then alphabetically
            const targets = [];
            for (const [symbol, targetSet] of state.transitions) {
                for (const target of targetSet) {
                    if (!visited.has(target)) {
                        visited.add(target);
                        targets.push({ symbol, target });
                    }
                }
            }
            targets.sort((a, b) => {
                if (a.symbol === EPSILON && b.symbol !== EPSILON) return 1;
                if (a.symbol !== EPSILON && b.symbol === EPSILON) return -1;
                return a.symbol.localeCompare(b.symbol);
            });
            targets.forEach(t => queue.push(t.target));
        }
        
        // Assign new IDs in BFS order
        order.forEach((state, idx) => {
            state.id = idx;
        });
    }

    construct(node) {
        switch (node.type) {
            case 'symbol':
                return this.constructSymbol(node.value);
            case 'epsilon':
                return this.constructEpsilon();
            case 'concat':
                return this.constructConcat(node.left, node.right);
            case 'union':
                return this.constructUnion(node.left, node.right);
            case 'star':
                return this.constructStar(node.operand);
            case 'plus':
                return this.constructPlus(node.operand);
            case 'optional':
                return this.constructOptional(node.operand);
            default:
                throw new Error(`Unknown AST node type: ${node.type}`);
        }
    }

    constructSymbol(symbol) {
        const start = this.createState();
        const accept = this.createState();
        start.addTransition(symbol, accept);
        return new NFA(start, accept);
    }

    constructEpsilon() {
        const state = this.createState();
        return new NFA(state, state);
    }

    constructConcat(left, right) {
        const nfa1 = this.construct(left);
        const nfa2 = this.construct(right);
        
        // Merge nfa2.start INTO nfa1.accept - copy all outgoing transitions
        for (const [symbol, targets] of nfa2.start.transitions) {
            for (const target of targets) {
                // If target was nfa2.start (self-loop), point to nfa1.accept instead
                const actualTarget = (target === nfa2.start) ? nfa1.accept : target;
                nfa1.accept.addTransition(symbol, actualTarget);
            }
        }
        
        // Determine the accept state
        if (nfa2.start === nfa2.accept) {
            return new NFA(nfa1.start, nfa1.accept);
        }
        
        return new NFA(nfa1.start, nfa2.accept);
    }

    constructUnion(left, right) {
        const nfa1 = this.construct(left);
        const nfa2 = this.construct(right);
        
        const start = this.createState();
        const accept = this.createState();
        
        // Connect start to both sub-NFA starts
        start.addTransition(EPSILON, nfa1.start);
        start.addTransition(EPSILON, nfa2.start);
        
        // Connect both accepts to final accept
        if (nfa1.accept !== nfa1.start) {
            nfa1.accept.addTransition(EPSILON, accept);
        } else {
            start.addTransition(EPSILON, accept);
        }
        
        if (nfa2.accept !== nfa2.start) {
            nfa2.accept.addTransition(EPSILON, accept);
        } else if (nfa1.accept !== nfa1.start) {
            // Only add if not already added
            start.addTransition(EPSILON, accept);
        }
        
        return new NFA(start, accept);
    }

    constructStar(operand) {
        const nfa = this.construct(operand);
        
        // If the inner NFA is trivial (single state), just return it as-is (it matches epsilon)
        if (nfa.start === nfa.accept) {
            return nfa;
        }
        
        // Create new start which is also the accept (for matching epsilon)
        const start = this.createState();
        
        // Epsilon to inner NFA
        start.addTransition(EPSILON, nfa.start);
        
        // Inner accept goes back to inner start for repetition
        nfa.accept.addTransition(EPSILON, nfa.start);
        
        // Inner accept also goes to new accept (which is start, for zero case)
        // But we need a separate accept to avoid confusion
        // Actually, simpler: inner accept epsilon to start
        nfa.accept.addTransition(EPSILON, start);
        
        return new NFA(start, start);
    }

    constructPlus(operand) {
        const nfa = this.construct(operand);
        
        if (nfa.start === nfa.accept) {
            return nfa;
        }
        
        // Accept loops back to start for repetition
        nfa.accept.addTransition(EPSILON, nfa.start);
        
        return new NFA(nfa.start, nfa.accept);
    }

    constructOptional(operand) {
        const nfa = this.construct(operand);
        
        if (nfa.start === nfa.accept) {
            return nfa;
        }
        
        // Epsilon from start directly to accept for skipping
        nfa.start.addTransition(EPSILON, nfa.accept);
        
        return new NFA(nfa.start, nfa.accept);
    }
}

class DFAState {
    constructor(id, nfaStates) {
        this.id = id;
        this.nfaStates = nfaStates;
        this.transitions = new Map();
        this.isAccepting = false;
        this.label = '';
    }

    addTransition(symbol, state) {
        this.transitions.set(symbol, state);
    }

    getTransition(symbol) {
        return this.transitions.get(symbol);
    }
}

class DFA {
    constructor() {
        this.start = null;
        this.states = [];
        this.alphabet = [];
        this.acceptingStates = [];
    }

    toJSON() {
        return {
            states: this.states.map(s => ({
                id: s.id,
                label: s.label,
                isAccepting: s.isAccepting,
                isStart: s === this.start
            })),
            transitions: this.states.flatMap(s => 
                Array.from(s.transitions.entries()).map(([symbol, target]) => ({
                    from: s.id,
                    to: target.id,
                    symbol: symbol
                }))
            ),
            alphabet: this.alphabet,
            startState: this.start.id
        };
    }
}

// Subset Construction
class SubsetConstruction {
    constructor(nfa) {
        this.nfa = nfa;
        this.stateCounter = 0;
    }

    convert() {
        const dfa = new DFA();
        dfa.alphabet = Array.from(this.nfa.alphabet).sort();
        
        // State mapping: serialized NFA state set -> DFA state
        const stateMap = new Map();
        
        // Initial state is epsilon closure of NFA start
        const initialClosure = this.nfa.epsilonClosure([this.nfa.start]);
        const initialState = this.createDFAState(initialClosure);
        stateMap.set(this.serializeStateSet(initialClosure), initialState);
        dfa.start = initialState;
        dfa.states.push(initialState);
        
        // Worklist algorithm
        const worklist = [initialState];
        
        while (worklist.length > 0) {
            const current = worklist.shift();
            
            for (const symbol of dfa.alphabet) {
                // Get states reachable via symbol
                const moved = this.nfa.move(current.nfaStates, symbol);
                if (moved.size === 0) continue;
                
                // Get epsilon closure of moved states
                const closure = this.nfa.epsilonClosure(moved);
                const serialized = this.serializeStateSet(closure);
                
                let targetState = stateMap.get(serialized);
                if (!targetState) {
                    targetState = this.createDFAState(closure);
                    stateMap.set(serialized, targetState);
                    dfa.states.push(targetState);
                    worklist.push(targetState);
                }
                
                current.addTransition(symbol, targetState);
            }
        }
        
        // Mark accepting states
        dfa.acceptingStates = dfa.states.filter(s => s.isAccepting);
        
        return dfa;
    }

    createDFAState(nfaStates) {
        const state = new DFAState(this.stateCounter++, nfaStates);
        
        // Check if any NFA state is accepting
        for (const nfaState of nfaStates) {
            if (nfaState.isAccepting) {
                state.isAccepting = true;
                break;
            }
        }
        
        // Create label from NFA state IDs
        const ids = Array.from(nfaStates).map(s => s.id).sort((a, b) => a - b);
        state.label = `{${ids.join(',')}}`;
        
        return state;
    }

    serializeStateSet(states) {
        const ids = Array.from(states).map(s => s.id).sort((a, b) => a - b);
        return ids.join(',');
    }
}

// Hopcroft's Algorithm
class DFAMinimizer {
    constructor(dfa) {
        this.dfa = dfa;
    }

    minimize() {
        // Remove unreachable states first
        this.removeUnreachable();
        
        if (this.dfa.states.length === 0) {
            return this.createEmptyDFA();
        }
        
        // Handle single state case
        if (this.dfa.states.length === 1) {
            const minDFA = new DFA();
            minDFA.alphabet = [...this.dfa.alphabet];
            const state = new DFAState(0, new Set());
            state.label = 'q0';
            state.isAccepting = this.dfa.states[0].isAccepting;
            minDFA.states.push(state);
            minDFA.start = state;
            if (state.isAccepting) minDFA.acceptingStates.push(state);
            
            // Copy self-transitions
            for (const symbol of this.dfa.alphabet) {
                const target = this.dfa.states[0].getTransition(symbol);
                if (target === this.dfa.states[0]) {
                    state.addTransition(symbol, state);
                }
            }
            return minDFA;
        }
        
        // Initial partition: accepting and non-accepting states
        const accepting = new Set(this.dfa.states.filter(s => s.isAccepting));
        const nonAccepting = new Set(this.dfa.states.filter(s => !s.isAccepting));
        
        let partitions = [];
        if (accepting.size > 0) partitions.push(accepting);
        if (nonAccepting.size > 0) partitions.push(nonAccepting);
        
        // Refine partitions until no more refinement possible
        let changed = true;
        while (changed) {
            changed = false;
            const newPartitions = [];
            
            for (const partition of partitions) {
                const split = this.splitPartition(partition, partitions);
                if (split.length > 1) {
                    changed = true;
                }
                newPartitions.push(...split);
            }
            
            partitions = newPartitions;
        }
        
        // Build minimized DFA from partitions
        return this.buildMinimizedDFA(partitions);
    }

    removeUnreachable() {
        const reachable = new Set();
        const stack = [this.dfa.start];
        
        while (stack.length > 0) {
            const state = stack.pop();
            if (reachable.has(state)) continue;
            reachable.add(state);
            
            for (const target of state.transitions.values()) {
                if (!reachable.has(target)) {
                    stack.push(target);
                }
            }
        }
        
        this.dfa.states = this.dfa.states.filter(s => reachable.has(s));
        this.dfa.acceptingStates = this.dfa.acceptingStates.filter(s => reachable.has(s));
    }

    splitPartition(partition, allPartitions) {
        if (partition.size <= 1) {
            return [partition];
        }
        
        const partitionArray = Array.from(partition);
        const representative = partitionArray[0];
        
        for (const symbol of this.dfa.alphabet) {
            const groups = new Map(); // partition index -> states
            
            for (const state of partition) {
                const target = state.getTransition(symbol);
                const targetPartitionIdx = target ? this.findPartitionIndex(target, allPartitions) : -1;
                
                if (!groups.has(targetPartitionIdx)) {
                    groups.set(targetPartitionIdx, new Set());
                }
                groups.get(targetPartitionIdx).add(state);
            }
            
            if (groups.size > 1) {
                return Array.from(groups.values());
            }
        }
        
        return [partition];
    }

    findPartitionIndex(state, partitions) {
        for (let i = 0; i < partitions.length; i++) {
            if (partitions[i].has(state)) {
                return i;
            }
        }
        return -1;
    }

    buildMinimizedDFA(partitions) {
        const minDFA = new DFA();
        minDFA.alphabet = [...this.dfa.alphabet];
        
        // Create new states for each partition
        const partitionToState = new Map();
        const stateToPartition = new Map();
        
        // First pass: identify start and create mapping
        let startPartitionIdx = -1;
        partitions.forEach((partition, idx) => {
            if (partition.has(this.dfa.start)) {
                startPartitionIdx = idx;
            }
            for (const state of partition) {
                stateToPartition.set(state, idx);
            }
        });
        
        // BFS from start partition to assign state numbers
        const visited = new Set();
        const order = [];
        const queue = [startPartitionIdx];
        visited.add(startPartitionIdx);
        
        while (queue.length > 0) {
            const idx = queue.shift();
            order.push(idx);
            
            const partition = partitions[idx];
            const representative = Array.from(partition)[0];
            
            for (const symbol of this.dfa.alphabet) {
                const target = representative.getTransition(symbol);
                if (target) {
                    const targetIdx = stateToPartition.get(target);
                    if (!visited.has(targetIdx)) {
                        visited.add(targetIdx);
                        queue.push(targetIdx);
                    }
                }
            }
        }
        
        // Add any unvisited partitions
        partitions.forEach((_, idx) => {
            if (!visited.has(idx)) {
                order.push(idx);
            }
        });
        
        // Create states in BFS order
        order.forEach((partitionIdx, newId) => {
            const partition = partitions[partitionIdx];
            const representative = Array.from(partition)[0];
            const isAccepting = representative.isAccepting;
            const isStart = partition.has(this.dfa.start);
            
            const newState = new DFAState(newId, new Set());
            newState.isAccepting = isAccepting;
            newState.label = `q${newId}`;
            
            partitionToState.set(partitionIdx, newState);
            
            minDFA.states.push(newState);
            if (isStart) {
                minDFA.start = newState;
            }
            if (isAccepting) {
                minDFA.acceptingStates.push(newState);
            }
        });
        
        // Add transitions
        partitions.forEach((partition, idx) => {
            const representative = Array.from(partition)[0];
            const newState = partitionToState.get(idx);
            
            for (const symbol of this.dfa.alphabet) {
                const target = representative.getTransition(symbol);
                if (target) {
                    const targetPartitionIdx = stateToPartition.get(target);
                    const targetState = partitionToState.get(targetPartitionIdx);
                    newState.addTransition(symbol, targetState);
                }
            }
        });
        
        return minDFA;
    }

    createEmptyDFA() {
        const dfa = new DFA();
        dfa.alphabet = [...this.dfa.alphabet];
        const state = new DFAState(0, new Set());
        state.label = 'q0';
        dfa.states.push(state);
        dfa.start = state;
        return dfa;
    }
}

function nfaToJSON(nfa) {
    const states = Array.from(nfa.states).map(s => ({
        id: s.id,
        label: `q${s.id}`,
        isAccepting: s.isAccepting,
        isStart: s === nfa.start
    }));
    
    const transitions = [];
    for (const state of nfa.states) {
        for (const [symbol, targets] of state.transitions) {
            for (const target of targets) {
                transitions.push({
                    from: state.id,
                    to: target.id,
                    symbol: symbol
                });
            }
        }
    }
    
    return {
        states,
        transitions,
        alphabet: Array.from(nfa.alphabet),
        startState: nfa.start.id
    };
}