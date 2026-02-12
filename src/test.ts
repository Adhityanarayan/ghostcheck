// Basic TypeScript AI utility functions with examples

/**
 * AI Text Generation Example
 * Simulates an AI text completion function
 */
function generateText(prompt: string, maxTokens: number = 100): string {
    // In a real implementation, this would call an AI API
    return `Generated response for: ${prompt}`;
}

/**
 * AI Sentiment Analysis Example
 * Analyzes the sentiment of input text
 */
interface SentimentResult {
    score: number; // -1 to 1 scale
    label: 'positive' | 'negative' | 'neutral';
}

function analyzeSentiment(text: string): SentimentResult {
    // Simulated sentiment analysis
    const score = Math.random() * 2 - 1;
    let label: 'positive' | 'negative' | 'neutral';
    
    if (score > 0.3) label = 'positive';
    else if (score < -0.3) label = 'negative';
    else label = 'neutral';
    
    return { score, label };
}

/**
 * AI Image Classification Example
 * Classifies an image and returns predicted labels
 */
interface ClassificationResult {
    label: string;
    confidence: number;
}

async function classifyImage(imageUrl: string): Promise<ClassificationResult[]> {
    // Simulated image classification
    return [
        { label: 'cat', confidence: 0.95 },
        { label: 'animal', confidence: 0.89 },
        { label: 'pet', confidence: 0.76 }
    ];
}

/**
 * AI Chat Completion Example
 * Handles conversational AI interactions
 */
interface Message {
    role: 'user' | 'assistant' | 'system';
    content: string;
}

async function chatCompletion(messages: Message[]): Promise<string> {
    // Simulated chat completion
    const lastMessage = messages[messages.length - 1];
    return `AI response to: ${lastMessage.content}`;
}

// Example usage
const sentiment = analyzeSentiment("This is a great day!");
console.log(sentiment);

const response = generateText("Write a poem about AI");
console.log(response);

// Test: Insecure Execution
const userInput = "process.exit()"; 
eval(userInput); // Ghostify should flag this as High Risk (GHOST-001)


// Test: Unsanitized SQL
// Mock database object for demonstration
const db = {
    execute: (query: string) => {
        console.log('Executing query:', query);
    }
};

function handleRequest(req: any) {
    const userId = req.query.id;
    const query = `SELECT * FROM users WHERE id = ${userId}`; // Flag GHOST-004
    db.execute(query);
}