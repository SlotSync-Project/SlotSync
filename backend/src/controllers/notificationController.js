const { query } = require('../config/db');

async function getMyNotifications(req, res) {
  try {
    const result = await query(
      `SELECT id, type, title, message, is_read, metadata, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );

    const unreadCount = result.rows.filter((n) => !n.is_read).length;

    return res.status(200).json({
      success: true,
      data: result.rows,
      unreadCount,
    });
  } catch (err) {
    console.error('Get Notifications Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to load notifications',
      error: err.message,
    });
  }
}

async function markAsRead(req, res) {
  try {
    const { id } = req.params;
    const result = await query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE id = $1 AND user_id = $2
       RETURNING id, is_read`,
      [id, req.user.id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    return res.status(200).json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error('Mark Read Error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update notification' });
  }
}

async function markAllAsRead(req, res) {
  try {
    await query(`UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND is_read = FALSE`, [
      req.user.id,
    ]);
    return res.status(200).json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    console.error('Mark All Read Error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update notifications' });
  }
}

module.exports = {
  getMyNotifications,
  markAsRead,
  markAllAsRead,
};
