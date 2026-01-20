document.addEventListener('DOMContentLoaded', () => {
    const regexInput = document.getElementById('regex-input');
    const convertBtn = document.getElementById('convert-btn');
    const errorMessage = document.getElementById('error-message');
    const diagramsSection = document.getElementById('diagrams-section');
    const transitionTables = document.getElementById('transition-tables');
    
    // Event listeners
    convertBtn.addEventListener('click', handleConvert);
    regexInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            handleConvert();
        }
    });
    
    // Handle conversion
    function handleConvert() {
        const regex = regexInput.value.trim();
        
        if (!regex) {
            showError('Please enter a regular expression.');
            return;
        }
        
        try {
            // Parse the regex
            const parser = new RegexParser(regex);
            const ast = parser.parse();
            
            // Get alphabet
            const alphabet = getAlphabet(ast);
            
            // Build NFA using Thompson's construction
            const thompson = new ThompsonConstruction();
            const nfa = thompson.build(ast);
            
            // Convert NFA to DFA using subset construction
            const subsetConstruction = new SubsetConstruction(nfa);
            const dfa = subsetConstruction.convert();
            
            // Minimize DFA using Hopcroft's algorithm
            const minimizer = new DFAMinimizer(dfa);
            const minDFA = minimizer.minimize();
            
            // Renumber states for cleaner labels
            renumberStates(minDFA);
            
            // Convert to JSON for visualization
            const nfaData = nfaToJSON(nfa);
            const dfaData = minDFA.toJSON();
            
            // Generate example strings
            const examples = generateExampleStrings(minDFA, 5);
            displayExamples(examples);
            
            // Display diagrams
            displayDiagrams(nfaData, dfaData, alphabet);
            
            // Hide error, show diagrams
            hideError();
            document.getElementById('examples-section').classList.remove('hidden');
            diagramsSection.classList.remove('hidden');
            transitionTables.classList.remove('hidden');
            
        } catch (error) {
            showError(`Error: ${error.message}`);
            document.getElementById('examples-section').classList.add('hidden');
            diagramsSection.classList.add('hidden');
            transitionTables.classList.add('hidden');
        }
    }
    
    function renumberStates(dfa) {
        // Sort states: start first, then by current id, accepting states at the end
        const startState = dfa.start;
        const acceptingSet = new Set(dfa.acceptingStates);
        
        // BFS from start to get proper order
        const visited = new Set();
        const order = [];
        const queue = [startState];
        visited.add(startState);
        
        while (queue.length > 0) {
            const state = queue.shift();
            order.push(state);
            
            // Get transitions sorted by symbol
            const transitions = Array.from(state.transitions.entries())
                .sort((a, b) => a[0].localeCompare(b[0]));
            
            for (const [symbol, target] of transitions) {
                if (!visited.has(target)) {
                    visited.add(target);
                    queue.push(target);
                }
            }
        }
        
        // Renumber in order
        order.forEach((state, idx) => {
            state.id = idx;
            state.label = `q${idx}`;
        });
        
        // Update dfa.states array to match order
        dfa.states = order;
    }
    
    function displayDiagrams(nfaData, dfaData, alphabet) {
        // Display NFA info
        const nfaInfo = document.getElementById('nfa-info');
        nfaInfo.innerHTML = `
            <span><strong>States:</strong> ${nfaData.states.length}</span>
            <span><strong>Transitions:</strong> ${nfaData.transitions.length}</span>
            <span><strong>Alphabet:</strong> {${alphabet.join(', ')}}</span>
        `;
        
        // Display DFA info
        const dfaInfo = document.getElementById('dfa-info');
        dfaInfo.innerHTML = `
            <span><strong>States:</strong> ${dfaData.states.length}</span>
            <span><strong>Transitions:</strong> ${dfaData.transitions.length}</span>
            <span><strong>Alphabet:</strong> {${alphabet.join(', ')}}</span>
        `;
        
        // Render NFA diagram
        const nfaVisualizer = new AutomataVisualizer('nfa-diagram', nfaData);
        nfaVisualizer.render();
        
        // Render DFA diagram
        const dfaVisualizer = new AutomataVisualizer('dfa-diagram', dfaData);
        dfaVisualizer.render();
        
        // Generate transition tables
        document.getElementById('nfa-table').innerHTML = generateTransitionTable(nfaData, true);
        document.getElementById('dfa-table').innerHTML = generateTransitionTable(dfaData, false);
    }
    
    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.classList.remove('hidden');
    }
    
    function hideError() {
        errorMessage.classList.add('hidden');
    }
    
    function generateExampleStrings(dfa, count) {
        const examples = [];
        const alphabet = dfa.alphabet;
        const acceptingSet = new Set(dfa.acceptingStates.map(s => s.id));
        
        // BFS to find accepting strings
        // Each queue item: { state, string }
        const queue = [{ state: dfa.start, string: '' }];
        const visited = new Map(); // Map of state.id -> set of strings that reached it
        visited.set(dfa.start.id, new Set(['']));
        
        // Check if start state is accepting (empty string accepted)
        if (acceptingSet.has(dfa.start.id)) {
            examples.push('ε (empty string)');
        }
        
        // BFS with length limit to avoid infinite loops
        const maxLength = 10;
        
        while (queue.length > 0 && examples.length < count) {
            const { state, string } = queue.shift();
            
            // Skip if string is too long
            if (string.length >= maxLength) continue;
            
            // Try each symbol in alphabet
            for (const symbol of alphabet) {
                const nextState = state.transitions.get(symbol);
                if (!nextState) continue;
                
                const newString = string + symbol;
                
                // Check if we've generated this string before
                let dominated = false;
                if (visited.has(nextState.id)) {
                    const prevStrings = visited.get(nextState.id);
                    // Only skip if we've reached this state with a shorter or equal string
                    for (const prev of prevStrings) {
                        if (prev.length <= newString.length && newString.startsWith(prev.slice(0, prev.length))) {
                            // Allow if we haven't found enough examples yet
                        }
                    }
                }
                
                // Track this path
                if (!visited.has(nextState.id)) {
                    visited.set(nextState.id, new Set());
                }
                
                // Check if this string is accepting
                if (acceptingSet.has(nextState.id)) {
                    // Only add if we haven't seen this exact string
                    if (!examples.includes(newString)) {
                        examples.push(newString);
                        if (examples.length >= count) break;
                    }
                }
                
                // Continue exploring
                queue.push({ state: nextState, string: newString });
            }
        }
        
        // Sort by length, then alphabetically
        examples.sort((a, b) => {
            const aLen = a === 'ε (empty string)' ? 0 : a.length;
            const bLen = b === 'ε (empty string)' ? 0 : b.length;
            if (aLen !== bLen) return aLen - bLen;
            return a.localeCompare(b);
        });
        
        return examples.slice(0, count);
    }
    
    function displayExamples(examples) {
        const container = document.getElementById('examples-list');
        
        if (examples.length === 0) {
            container.innerHTML = '<p class="no-examples">No example strings found (language may be empty)</p>';
            return;
        }
        
        let html = '<ol class="examples">';
        examples.forEach((str, idx) => {
            const displayStr = str === 'ε (empty string)' ? '<em>ε</em> (empty string)' : `<code>${str}</code>`;
            html += `<li>${displayStr}</li>`;
        });
        html += '</ol>';
        
        container.innerHTML = html;
    }
    
    // Load example on page load
    regexInput.value = '(a|b)*abb';
});