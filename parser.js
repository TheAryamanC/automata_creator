class RegexParser {
    constructor(regex) {
        this.regex = this.preprocess(regex);
        this.pos = 0;
    }

    preprocess(regex) {
        // Replace epsilon symbols
        regex = regex.replace(/ε/g, '$').replace(/\\e/g, '$');
        
        // Add explicit concatenation operator '.'
        let result = '';
        for (let i = 0; i < regex.length; i++) {
            const c = regex[i];
            result += c;
            
            if (i < regex.length - 1) {
                const next = regex[i + 1];
                
                // Add concatenation between:
                // - symbol/)/*/+/? followed by symbol/(
                if ((this.isSymbol(c) || c === ')' || c === '*' || c === '+' || c === '?') &&
                    (this.isSymbol(next) || next === '(')) {
                    result += '.';
                }
            }
        }
        
        return result;
    }

    isSymbol(c) {
        return c && /[a-zA-Z0-9$]/.test(c);
    }

    parse() {
        const ast = this.parseUnion();
        if (this.pos < this.regex.length) {
            throw new Error(`Unexpected character '${this.regex[this.pos]}' at position ${this.pos}`);
        }
        return ast;
    }

    parseUnion() {
        let left = this.parseConcat();
        
        while (this.pos < this.regex.length && this.regex[this.pos] === '|') {
            this.pos++; // consume '|'
            const right = this.parseConcat();
            left = { type: 'union', left, right };
        }
        
        return left;
    }

    parseConcat() {
        let left = this.parseUnary();
        
        while (this.pos < this.regex.length && this.regex[this.pos] === '.') {
            this.pos++; // consume '.'
            const right = this.parseUnary();
            left = { type: 'concat', left, right };
        }
        
        return left;
    }

    parseUnary() {
        let node = this.parseAtom();
        
        while (this.pos < this.regex.length) {
            const c = this.regex[this.pos];
            if (c === '*') {
                this.pos++;
                node = { type: 'star', operand: node };
            } else if (c === '+') {
                this.pos++;
                node = { type: 'plus', operand: node };
            } else if (c === '?') {
                this.pos++;
                node = { type: 'optional', operand: node };
            } else {
                break;
            }
        }
        
        return node;
    }

    parseAtom() {
        if (this.pos >= this.regex.length) {
            throw new Error('Unexpected end of expression');
        }
        
        const c = this.regex[this.pos];
        
        if (c === '(') {
            this.pos++; // consume '('
            const node = this.parseUnion();
            if (this.pos >= this.regex.length || this.regex[this.pos] !== ')') {
                throw new Error('Missing closing parenthesis');
            }
            this.pos++; // consume ')'
            return node;
        }
        
        if (this.isSymbol(c)) {
            this.pos++;
            if (c === '$') {
                return { type: 'epsilon' };
            }
            return { type: 'symbol', value: c };
        }
        
        throw new Error(`Unexpected character '${c}' at position ${this.pos}`);
    }
}

function getAlphabet(ast) {
    const alphabet = new Set();
    
    function traverse(node) {
        if (!node) return;
        
        switch (node.type) {
            case 'symbol':
                alphabet.add(node.value);
                break;
            case 'union':
            case 'concat':
                traverse(node.left);
                traverse(node.right);
                break;
            case 'star':
            case 'plus':
            case 'optional':
                traverse(node.operand);
                break;
        }
    }
    
    traverse(ast);
    return Array.from(alphabet).sort();
}