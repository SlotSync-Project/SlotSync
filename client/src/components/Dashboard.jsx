
function Dashboard({ user, onLogout }) {
    const role = user.role;

    return (
        <div className="container mt-5">

            <div className="d-flex justify-content-between align-items-center mb-4">
                <div>
                    <h2>Welcome, {user.name}</h2>
                    <p className="text-muted">
                        SlotSync - Smart Academic Scheduling System
                    </p>
                </div>

                <span className="badge bg-primary fs-6">
                    {role}
                </span>
            </div>

            {role === "ADMIN" && (
                <div className="card p-4">
                    <h4>Admin Dashboard</h4>
                    <p>Manage users and oversee the entire system.</p>
                </div>
            )}

            {role === "HOD" && (
                <div className="card p-4">
                    <h4>HOD Dashboard</h4>
                    <p>Manage faculty and departmental timetables.</p>
                </div>
            )}

            {role === "FACULTY" && (
                <div className="card p-4">
                    <h4>Faculty Dashboard</h4>
                    <p>View your timetable and academic information.</p>
                </div>
            )}
                <button className="btn btn-outline-danger" onClick={onLogout}>Logout</button>

        </div>
        
    );
}

export default Dashboard;
