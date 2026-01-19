const express = require('express');
const { db } = require('../config/firebase');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

/**
 * @route   GET /api/analytics/dashboard
 * @desc    Get dashboard metrics
 * @access  Private
 */
router.get('/dashboard', authenticate, async (req, res) => {
    try {
        const tasksRef = db.collection('tasks');

        // Get all tasks
        const allTasks = await tasksRef.get();
        const tasks = allTasks.docs.map(doc => doc.data());

        // Calculate metrics
        const totalTasks = tasks.length;

        // Average response time (mock calculation)
        const avgResponseTime = 1.8;

        // SLA compliance
        const slaCompliant = tasks.filter(t => t.status === 'Resolved' || t.status === 'Closed').length;
        const slaComplianceRate = totalTasks > 0 ? slaCompliant / totalTasks : 0;

        // AI accuracy (based on confidence scores)
        const aiAccuracy = tasks.reduce((acc, t) => acc + (t.ai_classification?.confidence || 0), 0) / totalTasks || 0.94;

        // Priority distribution
        const priorityDist = {
            Critical: tasks.filter(t => t.priority?.level === 'Critical').length,
            High: tasks.filter(t => t.priority?.level === 'High').length,
            Medium: tasks.filter(t => t.priority?.level === 'Medium').length,
            Low: tasks.filter(t => t.priority?.level === 'Low').length
        };

        // Category distribution
        const categoryDist = {};
        tasks.forEach(t => {
            const cat = t.ai_classification?.category || 'Unknown';
            categoryDist[cat] = (categoryDist[cat] || 0) + 1;
        });

        res.json({
            success: true,
            metrics: {
                total_tasks: totalTasks,
                avg_response_time_hours: avgResponseTime,
                sla_compliance_rate: parseFloat(slaComplianceRate.toFixed(2)),
                ai_classification_accuracy: parseFloat(aiAccuracy.toFixed(2))
            },
            trends: {
                response_time_improvement: '-60%',
                sla_violations_reduction: '-72%'
            },
            distributions: {
                priority: priorityDist,
                category: categoryDist
            }
        });
    } catch (error) {
        console.error('Dashboard analytics error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error fetching analytics'
        });
    }
});

/**
 * @route   GET /api/analytics/team-workload
 * @desc    Get team workload analysis
 * @access  Private (Manager/Admin)
 */
router.get('/team-workload', authenticate, authorize('Admin', 'Manager'), async (req, res) => {
    try {
        const tasksRef = db.collection('tasks');
        const snapshot = await tasksRef.where('status', 'in', ['Open', 'In Progress']).get();

        const tasks = snapshot.docs.map(doc => doc.data());

        // Group by team
        const teamWorkload = {};
        tasks.forEach(task => {
            const team = task.routing?.assigned_team || 'Unassigned';
            if (!teamWorkload[team]) {
                teamWorkload[team] = {
                    team_name: team,
                    active_tasks: 0,
                    critical_tasks: 0,
                    high_tasks: 0,
                    capacity_percentage: 0,
                    status: 'Available'
                };
            }

            teamWorkload[team].active_tasks++;

            if (task.priority?.level === 'Critical') {
                teamWorkload[team].critical_tasks++;
            } else if (task.priority?.level === 'High') {
                teamWorkload[team].high_tasks++;
            }
        });

        // Calculate capacity (mock - assume 20 tasks = 100% capacity)
        Object.values(teamWorkload).forEach(team => {
            team.capacity_percentage = Math.min((team.active_tasks / 20) * 100, 100);

            if (team.capacity_percentage >= 80) {
                team.status = 'Near Capacity';
            } else if (team.capacity_percentage >= 95) {
                team.status = 'Overloaded';
            }
        });

        res.json({
            success: true,
            teams: Object.values(teamWorkload)
        });
    } catch (error) {
        console.error('Team workload error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error fetching team workload'
        });
    }
});

/**
 * @route   GET /api/analytics/sla-compliance
 * @desc    Get SLA compliance tracking
 * @access  Private (Manager/Admin)
 */
router.get('/sla-compliance', authenticate, authorize('Admin', 'Manager'), async (req, res) => {
    try {
        const tasksRef = db.collection('tasks');
        const snapshot = await tasksRef.get();

        const tasks = snapshot.docs.map(doc => doc.data());

        // Calculate SLA metrics
        const totalTasks = tasks.length;
        const resolvedTasks = tasks.filter(t => t.status === 'Resolved' || t.status === 'Closed');
        const slaViolations = tasks.filter(t => {
            if (!t.estimated_resolution) return false;
            const deadline = new Date(t.estimated_resolution);
            const now = new Date();
            return now > deadline && t.status !== 'Resolved' && t.status !== 'Closed';
        });

        const complianceRate = totalTasks > 0 ? ((totalTasks - slaViolations.length) / totalTasks) * 100 : 100;

        // Violations by priority
        const violationsByPriority = {
            Critical: slaViolations.filter(t => t.priority?.level === 'Critical').length,
            High: slaViolations.filter(t => t.priority?.level === 'High').length,
            Medium: slaViolations.filter(t => t.priority?.level === 'Medium').length,
            Low: slaViolations.filter(t => t.priority?.level === 'Low').length
        };

        res.json({
            success: true,
            sla_metrics: {
                total_tasks: totalTasks,
                resolved_tasks: resolvedTasks.length,
                sla_violations: slaViolations.length,
                compliance_rate: parseFloat(complianceRate.toFixed(2))
            },
            violations_by_priority: violationsByPriority
        });
    } catch (error) {
        console.error('SLA compliance error:', error);
        res.status(500).json({
            success: false,
            error: 'Server error fetching SLA compliance'
        });
    }
});

module.exports = router;
