const { db } = require('../config/firebase');

/**
 * Audit Logging Middleware
 */
const auditLog = async (req, res, next) => {
    // Store original send function
    const originalSend = res.send;

    // Override send to capture response
    res.send = function (data) {
        res.send = originalSend;

        // Log the action asynchronously
        setImmediate(async () => {
            try {
                const logEntry = {
                    timestamp: new Date().toISOString(),
                    user_id: req.user?.userId || 'anonymous',
                    user_role: req.user?.role || 'unknown',
                    action: `${req.method} ${req.path}`,
                    ip_address: req.ip,
                    user_agent: req.headers['user-agent'],
                    status_code: res.statusCode,
                    request_body: req.method !== 'GET' ? req.body : null,
                };

                // Save to Firestore
                await db.collection('audit_logs').add(logEntry);
            } catch (error) {
                console.error('Audit logging error:', error);
            }
        });

        return res.send(data);
    };

    next();
};

module.exports = auditLog;
