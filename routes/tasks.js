const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../config/firebase');
const { analyzeTask } = require('../ai/classifier');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

/**
 * @route   POST /api/tasks
 * @desc    Create new task with AI classification
 * @access  Private
 */
router.post('/', authenticate, async (req, res) => {
    try {
        const { title, description, sla_hours, requester } = req.body;

        // Validation
        if (!title || !description) {
            return res.status(400).json({
                success: false,
                error: 'Title and description are required'
            });
        }

        // AI Analysis
        const aiAnalysis = analyzeTask({ title, description, sla_hours });

        // Generate task ID
        const taskId = `TSK-${new Date().getFullYear()}-${uuidv4().substring(0, 6).toUpperCase()}`;

        // Calculate estimated resolution time
        const slaHoursNum = sla_hours || 24;
        const estimatedResolution = new Date();
        estimatedResolution.setHours(estimatedResolution.getHours() + slaHoursNum);

        // Create task document
        const taskData = {
            task_id: taskId,
            title,
            description,
            requester: requester || req.user.email,
            created_by: req.user.userId,
            status: 'Open',
            ai_classification: {
                category: aiAnalysis.classification.category,
                confidence: aiAnalysis.classification.confidence,
                reasoning: aiAnalysis.classification.reasoning
            },
            priority: {
                level: aiAnalysis.priority.level,
                urgency_score: aiAnalysis.priority.urgency_score,
                confidence: aiAnalysis.priority.confidence,
                factors: aiAnalysis.priority.factors
            },
            routing: {
                assigned_team: aiAnalysis.routing.assigned_team,
                routing_logic: aiAnalysis.routing.routing_logic,
                alternative_teams: aiAnalysis.routing.alternative_teams
            },
            sla_hours: slaHoursNum,
            estimated_resolution: estimatedResolution.toISOString(),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        // Save to Firestore
        const docRef = await db.collection('tasks').add(taskData);

        res.status(201).json({
            success: true,
            task: {
                id: docRef.id,
                ...taskData
            }
        });
    } catch (error) {
        console.error('Task creation error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error creating task'
        });
    }
});

/**
 * @route   GET /api/tasks
 * @desc    Get all tasks with filters
 * @access  Private
 */
router.get('/', authenticate, async (req, res) => {
    try {
        const { status, priority, team, category, limit = 50 } = req.query;

        let query = db.collection('tasks');

        // Apply filters
        if (status) {
            query = query.where('status', '==', status);
        }
        if (priority) {
            query = query.where('priority.level', '==', priority);
        }
        if (team) {
            query = query.where('routing.assigned_team', '==', team);
        }
        if (category) {
            query = query.where('ai_classification.category', '==', category);
        }

        // Order by creation date
        query = query.orderBy('created_at', 'desc').limit(parseInt(limit));

        const snapshot = await query.get();

        const tasks = [];
        snapshot.forEach(doc => {
            tasks.push({
                id: doc.id,
                ...doc.data()
            });
        });

        res.json({
            success: true,
            count: tasks.length,
            tasks
        });
    } catch (error) {
        console.error('Task fetch error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error fetching tasks'
        });
    }
});

/**
 * @route   GET /api/tasks/:id
 * @desc    Get single task
 * @access  Private
 */
router.get('/:id', authenticate, async (req, res) => {
    try {
        const doc = await db.collection('tasks').doc(req.params.id).get();

        if (!doc.exists) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }

        res.json({
            success: true,
            task: {
                id: doc.id,
                ...doc.data()
            }
        });
    } catch (error) {
        console.error('Task fetch error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error fetching task'
        });
    }
});

/**
 * @route   PUT /api/tasks/:id
 * @desc    Update task
 * @access  Private
 */
router.put('/:id', authenticate, async (req, res) => {
    try {
        const { status, assigned_to, notes } = req.body;

        const taskRef = db.collection('tasks').doc(req.params.id);
        const doc = await taskRef.get();

        if (!doc.exists) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }

        const updateData = {
            updated_at: new Date().toISOString(),
            updated_by: req.user.userId
        };

        if (status) updateData.status = status;
        if (assigned_to) updateData.assigned_to = assigned_to;
        if (notes) updateData.notes = notes;

        await taskRef.update(updateData);

        const updated = await taskRef.get();

        res.json({
            success: true,
            task: {
                id: updated.id,
                ...updated.data()
            }
        });
    } catch (error) {
        console.error('Task update error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error updating task'
        });
    }
});

/**
 * @route   DELETE /api/tasks/:id
 * @desc    Delete task
 * @access  Private (Admin/Manager only)
 */
router.delete('/:id', authenticate, authorize('Admin', 'Manager'), async (req, res) => {
    try {
        const taskRef = db.collection('tasks').doc(req.params.id);
        const doc = await taskRef.get();

        if (!doc.exists) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }

        await taskRef.delete();

        res.json({
            success: true,
            message: 'Task deleted successfully'
        });
    } catch (error) {
        console.error('Task deletion error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error deleting task'
        });
    }
});

/**
 * @route   POST /api/tasks/:id/route
 * @desc    Re-route task with AI
 * @access  Private (Manager/Admin only)
 */
router.post('/:id/route', authenticate, authorize('Admin', 'Manager'), async (req, res) => {
    try {
        const { override_team } = req.body;

        const taskRef = db.collection('tasks').doc(req.params.id);
        const doc = await taskRef.get();

        if (!doc.exists) {
            return res.status(404).json({
                success: false,
                error: 'Task not found'
            });
        }

        const task = doc.data();

        // Re-analyze if no override
        let newRouting;
        if (override_team) {
            newRouting = {
                assigned_team: override_team,
                routing_logic: {
                    manual_override: true,
                    overridden_by: req.user.userId
                }
            };
        } else {
            const aiAnalysis = analyzeTask({
                title: task.title,
                description: task.description,
                sla_hours: task.sla_hours
            });
            newRouting = aiAnalysis.routing;
        }

        await taskRef.update({
            routing: newRouting,
            updated_at: new Date().toISOString(),
            updated_by: req.user.userId
        });

        const updated = await taskRef.get();

        res.json({
            success: true,
            task: {
                id: updated.id,
                ...updated.data()
            }
        });
    } catch (error) {
        console.error('Task routing error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error routing task'
        });
    }
});

module.exports = router;
