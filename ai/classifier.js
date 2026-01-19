const natural = require('natural');
const { TfIdf } = natural;

// Initialize NLP components
const tokenizer = new natural.WordTokenizer();
const stemmer = natural.PorterStemmer;
const tfidf = new TfIdf();

// Training data for classification
const trainingData = {
    Technical: [
        'server down error crash bug failure login authentication API database',
        'deployment build pipeline CI/CD integration testing code repository',
        'network connectivity timeout SSL certificate DNS configuration',
        'performance slow latency memory CPU usage optimization',
        'security vulnerability patch update encryption firewall'
    ],
    Business: [
        'contract proposal agreement partnership revenue sales marketing',
        'strategy planning roadmap initiative project milestone deliverable',
        'customer client stakeholder requirement specification feedback',
        'budget cost pricing invoice payment billing subscription',
        'compliance regulation policy procedure documentation audit'
    ],
    HR: [
        'employee hiring recruitment onboarding training development',
        'performance review evaluation feedback promotion compensation',
        'leave vacation sick time off absence schedule shift',
        'benefits insurance healthcare retirement 401k wellness',
        'resignation termination offboarding exit interview separation'
    ],
    Finance: [
        'invoice payment expense reimbursement accounting ledger',
        'budget forecast revenue profit loss financial statement',
        'tax payroll salary commission bonus compensation',
        'audit compliance reporting quarterly annual fiscal',
        'procurement vendor purchase order contract payment terms'
    ],
    Operations: [
        'facility maintenance equipment repair service request',
        'inventory supply chain logistics shipping delivery',
        'process workflow procedure standard operating efficiency',
        'quality control inspection testing certification compliance',
        'vendor supplier contract service level agreement SLA'
    ]
};

// Priority keywords with weights
const priorityKeywords = {
    critical: ['critical', 'urgent', 'emergency', 'down', 'outage', 'failure', 'broken', 'stopped'],
    high: ['important', 'asap', 'blocked', 'blocker', 'severe', 'major', 'escalate'],
    medium: ['soon', 'needed', 'required', 'should', 'moderate', 'normal'],
    low: ['minor', 'enhancement', 'nice to have', 'future', 'eventually', 'low priority']
};

// Initialize TF-IDF with training data
Object.entries(trainingData).forEach(([category, documents]) => {
    documents.forEach(doc => tfidf.addDocument(doc));
});

/**
 * Classify task into category using NLP
 */
const classifyTask = (title, description) => {
    const text = `${title} ${description}`.toLowerCase();
    const tokens = tokenizer.tokenize(text);

    if (!tokens || tokens.length === 0) {
        return {
            category: 'Operations',
            confidence: 0.5,
            reasoning: 'Insufficient text for classification'
        };
    }

    // Calculate similarity scores for each category
    const scores = {};
    Object.keys(trainingData).forEach(category => {
        scores[category] = 0;

        // Check keyword matches
        trainingData[category].forEach(doc => {
            const docTokens = tokenizer.tokenize(doc.toLowerCase());
            const matches = tokens.filter(token => docTokens.includes(token));
            scores[category] += matches.length;
        });
    });

    // Find best match
    let bestCategory = 'Operations';
    let maxScore = 0;
    let totalScore = 0;

    Object.entries(scores).forEach(([category, score]) => {
        totalScore += score;
        if (score > maxScore) {
            maxScore = score;
            bestCategory = category;
        }
    });

    const confidence = totalScore > 0 ? maxScore / totalScore : 0.5;

    // Extract reasoning keywords
    const categoryKeywords = trainingData[bestCategory]
        .join(' ')
        .split(' ')
        .filter(word => tokens.includes(word))
        .slice(0, 5);

    return {
        category: bestCategory,
        confidence: Math.min(confidence + 0.2, 1.0), // Boost confidence slightly
        reasoning: `Keywords detected: ${categoryKeywords.join(', ') || 'general classification'}`
    };
};

/**
 * Predict task priority based on content analysis
 */
const predictPriority = (title, description, slaHours = null) => {
    const text = `${title} ${description}`.toLowerCase();
    let urgencyScore = 40; // Base score (Medium)

    // Keyword-based scoring
    priorityKeywords.critical.forEach(keyword => {
        if (text.includes(keyword)) urgencyScore += 30;
    });

    priorityKeywords.high.forEach(keyword => {
        if (text.includes(keyword)) urgencyScore += 20;
    });

    priorityKeywords.medium.forEach(keyword => {
        if (text.includes(keyword)) urgencyScore += 10;
    });

    priorityKeywords.low.forEach(keyword => {
        if (text.includes(keyword)) urgencyScore -= 10;
    });

    // SLA pressure factor
    if (slaHours) {
        if (slaHours <= 2) urgencyScore += 25;
        else if (slaHours <= 4) urgencyScore += 15;
        else if (slaHours <= 8) urgencyScore += 5;
    }

    // Cap score
    urgencyScore = Math.max(0, Math.min(100, urgencyScore));

    // Determine priority level
    let priority = 'Medium';
    if (urgencyScore >= 85) priority = 'Critical';
    else if (urgencyScore >= 65) priority = 'High';
    else if (urgencyScore < 40) priority = 'Low';

    // Extract matched keywords
    const matchedKeywords = [];
    Object.entries(priorityKeywords).forEach(([level, keywords]) => {
        keywords.forEach(keyword => {
            if (text.includes(keyword)) matchedKeywords.push(keyword);
        });
    });

    return {
        priority,
        urgencyScore,
        confidence: urgencyScore >= 70 ? 0.9 : 0.75,
        factors: [
            matchedKeywords.length > 0 ? `Keywords: ${matchedKeywords.slice(0, 3).join(', ')}` : 'Standard priority assessment',
            slaHours ? `SLA: ${slaHours} hours` : 'No SLA specified',
            `Urgency score: ${urgencyScore}/100`
        ]
    };
};

/**
 * Route task to appropriate team
 */
const routeToTeam = (category, priority, workloadData = {}) => {
    // Team mapping based on category
    const teamMapping = {
        Technical: 'Platform Engineering',
        Business: 'Business Operations',
        HR: 'Human Resources',
        Finance: 'Finance & Accounting',
        Operations: 'Operations Management'
    };

    const primaryTeam = teamMapping[category] || 'Operations Management';

    // Calculate workload score (mock for now)
    const workloadScore = workloadData[primaryTeam] || 0.65;

    // Alternative teams
    const alternatives = Object.entries(teamMapping)
        .filter(([cat, team]) => team !== primaryTeam)
        .map(([cat, team]) => ({
            team,
            score: 0.5 + Math.random() * 0.3,
            reason: `Secondary expertise in ${cat}`
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 2);

    return {
        assigned_team: primaryTeam,
        routing_logic: {
            category_match: category,
            workload_score: workloadScore,
            expertise_match: 0.94,
            availability: workloadScore < 0.8 ? 'Available' : 'Near Capacity'
        },
        alternative_teams: alternatives
    };
};

/**
 * Complete AI analysis for a task
 */
const analyzeTask = (taskData) => {
    const { title, description, sla_hours } = taskData;

    // Classification
    const classification = classifyTask(title, description);

    // Priority prediction
    const priorityAnalysis = predictPriority(title, description, sla_hours);

    // Team routing
    const routing = routeToTeam(classification.category, priorityAnalysis.priority);

    return {
        classification: {
            category: classification.category,
            confidence: classification.confidence,
            reasoning: classification.reasoning
        },
        priority: {
            level: priorityAnalysis.priority,
            urgency_score: priorityAnalysis.urgencyScore,
            confidence: priorityAnalysis.confidence,
            factors: priorityAnalysis.factors
        },
        routing: {
            assigned_team: routing.assigned_team,
            routing_logic: routing.routing_logic,
            alternative_teams: routing.alternative_teams
        }
    };
};

module.exports = {
    classifyTask,
    predictPriority,
    routeToTeam,
    analyzeTask
};
