const API_URL = 'http://localhost:3000/api';
let State = {
    token: localStorage.getItem('token') || null,
    user: JSON.parse(localStorage.getItem('user')) || null,
    expenses: [],
    categories: []
};

let quickPieChartInst = null;
let monthlyPieChartInst = null;
let monthlyBarChartInst = null;
let allMonthsChartInst = null;

// Init
document.addEventListener('DOMContentLoaded', () => {
    // Check initial theme
    if (localStorage.getItem('theme') === 'light') {
        document.body.classList.add('light-theme');
        document.querySelectorAll('.theme-toggle-btn').forEach(btn => btn.innerText = 'Dark Mode');
        Chart.defaults.color = '#475569';
    }

    if (State.token) {
        showDashboard();
    } else {
        showAuth();
    }
    
    // Auth Form Submit
    document.getElementById('auth-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const isLogin = document.getElementById('tab-login').classList.contains('active');
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        const endpoint = isLogin ? '/auth/login' : '/auth/register';

        try {
            const res = await fetch(`${API_URL}${endpoint}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            const data = await res.json();
            
            if (res.ok) {
                if (!isLogin) {
                    showToast('Registered successfully! Please login.', 'success');
                    switchAuthTab('login');
                } else {
                    State.token = data.token;
                    State.user = data.user;
                    localStorage.setItem('token', data.token);
                    localStorage.setItem('user', JSON.stringify(data.user));
                    showToast('Login successful', 'success');
                    showDashboard();
                }
            } else {
                showToast(data.error, 'error');
            }
        } catch (err) {
            showToast('Network error', 'error');
        }
    });

    // Expense Form Submit
    document.getElementById('expense-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('expense-id').value;
        const title = document.getElementById('expense-title').value;
        const amount = document.getElementById('expense-amount').value;
        const date = document.getElementById('expense-date').value;
        const category_id = document.getElementById('expense-category').value;
        const notes = document.getElementById('expense-notes').value;
        
        if (parseFloat(amount) <= 0) {
            showToast('Amount must be greater than 0', 'error');
            return;
        }
        
        const payload = { title, amount: parseFloat(amount), date, category_id, notes };
        
        try {
            const res = await fetch(`${API_URL}/expenses${id ? '/' + id : ''}`, {
                method: id ? 'PUT' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${State.token}`
                },
                body: JSON.stringify(payload)
            });
            
            if (res.ok) {
                showToast(`Expense ${id ? 'updated' : 'added'} successfully`, 'success');
                closeExpenseModal();
                fetchExpenses();
            } else {
                const data = await res.json();
                showToast(data.error, 'error');
            }
        } catch (err) {
            showToast('Error saving expense', 'error');
        }
    });

    document.getElementById('logout-btn').addEventListener('click', logout);
});

// UI Routing
function showAuth() {
    document.getElementById('dashboard-view').classList.remove('active');
    document.getElementById('dashboard-view').classList.add('hidden');
    document.getElementById('auth-view').classList.remove('hidden');
    document.getElementById('auth-view').classList.add('active');
}

function showDashboard() {
    document.getElementById('auth-view').classList.remove('active');
    document.getElementById('auth-view').classList.add('hidden');
    document.getElementById('dashboard-view').classList.remove('hidden');
    document.getElementById('dashboard-view').classList.add('active');
    
    document.getElementById('display-username').innerText = State.user?.username || 'User';
    
    // Initial fetch
    fetchCategories();
    fetchExpenses();
}

function logout() {
    State.token = null;
    State.user = null;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    showAuth();
}

function switchAuthTab(tab) {
    document.getElementById('tab-login').classList.remove('active');
    document.getElementById('tab-register').classList.remove('active');
    document.getElementById(`tab-${tab}`).classList.add('active');
    document.getElementById('auth-submit-btn').innerText = tab === 'login' ? 'Login' : 'Register';
}

function toggleTheme() {
    document.body.classList.toggle('light-theme');
    const isLight = document.body.classList.contains('light-theme');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    document.querySelectorAll('.theme-toggle-btn').forEach(btn => btn.innerText = isLight ? 'Dark Mode' : 'Light Mode');

    Chart.defaults.color = isLight ? '#475569' : '#94a3b8';
    const gridColor = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    
    if(quickPieChartInst) quickPieChartInst.update();
    if(monthlyPieChartInst) monthlyPieChartInst.update();
    if(monthlyBarChartInst) {
        monthlyBarChartInst.options.scales.y.grid.color = gridColor;
        monthlyBarChartInst.update();
    }
    if(allMonthsChartInst) {
        allMonthsChartInst.options.scales.x.grid.color = gridColor;
        allMonthsChartInst.options.scales.y.grid.color = gridColor;
        allMonthsChartInst.update();
    }
}

function showSection(sectionId) {
    document.querySelectorAll('.nav-links li').forEach(li => li.classList.remove('active'));
    event.currentTarget.parentElement.classList.add('active');
    
    document.querySelectorAll('.content-section').forEach(sec => sec.classList.remove('active', 'hidden'));
    document.querySelectorAll('.content-section').forEach(sec => {
        if (sec.id === `section-${sectionId}`) sec.classList.add('active');
        else sec.classList.add('hidden');
    });

    if (sectionId === 'charts') {
        document.getElementById('summary-month').value = '';
        fetchSummary('');
        fetchAllMonthsSummary();
    }
}

// Data Fetching
async function fetchCategories() {
    const res = await fetch(`${API_URL}/categories`, {
        headers: { 'Authorization': `Bearer ${State.token}` }
    });
    if (res.ok) {
        State.categories = await res.json();
        updateCategorySelects();
    } else if (res.status === 401) logout();
}

async function fetchExpenses() {
    let url = `${API_URL}/expenses?`;
    const filterCat = document.getElementById('filter-category').value;
    const filterDate = document.getElementById('filter-date').value;
    const filterMonth = document.getElementById('filter-month').value;
    
    if (filterCat) url += `categoryId=${filterCat}&`;
    if (filterDate) url += `date=${filterDate}&`;
    if (filterMonth && !filterDate) url += `month=${filterMonth}&`;
    
    const res = await fetch(url, { headers: { 'Authorization': `Bearer ${State.token}` }});
    if (res.ok) {
        State.expenses = await res.json();
        updateDashboardUI();
    } else if (res.status === 401) logout();
}

async function fetchSummary(month) {
    if (month === undefined) month = document.getElementById('summary-month').value;
    
    let url = `${API_URL}/expenses/summary/monthly`;
    if (month) url += `?month=${month}`;
    
    const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${State.token}` }
    });
    if (res.ok) {
        const data = await res.json();
        renderCharts(data);
    }
}

async function fetchAllMonthsSummary() {
    const res = await fetch(`${API_URL}/expenses/summary/all-months`, {
        headers: { 'Authorization': `Bearer ${State.token}` }
    });
    if (res.ok) {
        const data = await res.json();
        renderAllMonthsChart(data);
    }
}

// UI Updaters
function updateCategorySelects() {
    let html = '<option value="">All Categories</option>';
    let formHtml = '';
    State.categories.forEach(c => {
        html += `<option value="${c.id}">${c.name}</option>`;
        formHtml += `<option value="${c.id}">${c.name}</option>`;
    });
    document.getElementById('filter-category').innerHTML = html;
    document.getElementById('expense-category').innerHTML = formHtml;
}

function updateDashboardUI() {
    // Totals
    const totalAll = State.expenses.reduce((s, e) => s + e.amount, 0);
    const thisMonth = new Date().toISOString().slice(0, 7);
    const totalMonth = State.expenses.filter(e => e.date.startsWith(thisMonth)).reduce((s, e) => s + e.amount, 0);
    
    document.getElementById('total-expenses-val').innerText = `₹${totalAll.toFixed(2)}`;
    document.getElementById('month-expenses-val').innerText = `₹${totalMonth.toFixed(2)}`;
    
    // Recent List
    const recent = State.expenses.slice(0, 5);
    let recentHtml = '';
    recent.forEach(e => {
        recentHtml += `
            <div class="expense-item">
                <div class="exp-info">
                    <p class="exp-title">${e.title}</p>
                    <span class="exp-cat">${e.category_name || 'Uncategorized'}</span>
                </div>
                <div class="exp-meta">
                    <p class="amount">₹${e.amount.toFixed(2)}</p>
                    <p class="date">${e.date}</p>
                </div>
            </div>`;
    });
    if(recent.length === 0) recentHtml = '<p class="text-muted">No expenses yet.</p>';
    document.getElementById('recent-expenses-list').innerHTML = recentHtml;
    
    // Table
    let tableHtml = '';
    State.expenses.forEach(e => {
        tableHtml += `
            <tr>
                <td>${e.date}</td>
                <td>${e.title}</td>
                <td>${e.category_name || 'Uncategorized'}</td>
                <td style="color:var(--danger)">₹${e.amount.toFixed(2)}</td>
                <td class="action-btns">
                    <button class="edit-btn" onclick='editExpense(${JSON.stringify(e)})'>Edit</button>
                    <button class="delete-btn" onclick="deleteExpense(${e.id})">Delete</button>
                </td>
            </tr>`;
    });
    if(State.expenses.length === 0) {
        tableHtml = '<tr><td colspan="5" style="text-align:center">No expenses found.</td></tr>';
    }
    document.getElementById('all-expenses-tbody').innerHTML = tableHtml;

    // Quick Pie Chart for Recent
    renderQuickChart();
}

// Actions
function clearFilters() {
    document.getElementById('filter-month').value = '';
    document.getElementById('filter-date').value = '';
    document.getElementById('filter-category').value = '';
    fetchExpenses();
}

function openExpenseModal() {
    document.getElementById('expense-form').reset();
    document.getElementById('expense-id').value = '';
    document.getElementById('modal-title').innerText = 'Add Expense';
    document.getElementById('expense-date').value = new Date().toISOString().slice(0, 10);
    
    const modal = document.getElementById('expense-modal');
    modal.classList.remove('hidden');
}

function closeExpenseModal() {
    document.getElementById('expense-modal').classList.add('hidden');
}

function editExpense(exp) {
    document.getElementById('expense-id').value = exp.id;
    document.getElementById('expense-title').value = exp.title;
    document.getElementById('expense-amount').value = exp.amount;
    document.getElementById('expense-date').value = exp.date;
    document.getElementById('expense-category').value = exp.category_id;
    document.getElementById('expense-notes').value = exp.notes || '';
    
    document.getElementById('modal-title').innerText = 'Edit Expense';
    document.getElementById('expense-modal').classList.remove('hidden');
}

async function deleteExpense(id) {
    if (!confirm('Are you sure you want to delete this expense?')) return;
    try {
        const res = await fetch(`${API_URL}/expenses/${id}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${State.token}` }
        });
        if (res.ok) {
            showToast('Expense deleted', 'success');
            fetchExpenses();
        } else showToast('Error deleting expense', 'error');
    } catch(e) {
        showToast('Network error', 'error');
    }
}

async function openCategoryPrompt() {
    const name = prompt('Enter new category name:');
    if (!name?.trim()) return;
    
    try {
        const res = await fetch(`${API_URL}/categories`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${State.token}` },
            body: JSON.stringify({ name })
        });
        if (res.ok) {
            showToast('Category created', 'success');
            await fetchCategories();
            const data = await res.json();
            
            // Check if modal is hidden (meaning we triggered it from dashboard filter)
            const isModalHidden = document.getElementById('expense-modal').classList.contains('hidden');
            if (isModalHidden) {
                document.getElementById('filter-category').value = data.id;
                fetchExpenses(); // fetch and filter right away
            } else {
                document.getElementById('expense-category').value = data.id;
            }
        } else showToast('Error creating category', 'error');
    } catch(e) { showToast('Network error', 'error'); }
}

// Toast
function showToast(msg, type='info') {
    const toast = document.getElementById('toast');
    toast.innerText = msg;
    if (type === 'error') toast.style.borderLeftColor = 'var(--danger)';
    else toast.style.borderLeftColor = 'var(--success)';
    
    toast.classList.add('show');
    setTimeout(() => { toast.classList.remove('show'); }, 3000);
}

// Charts
Chart.defaults.color = '#94a3b8';
Chart.defaults.font.family = 'Inter';

function renderQuickChart() {
    const ctx = document.getElementById('quickPieChart');
    if (quickPieChartInst) quickPieChartInst.destroy();
    
    // Group all current loaded expenses by category
    const map = {};
    State.expenses.forEach(e => {
        map[e.category_name] = (map[e.category_name] || 0) + e.amount;
    });
    const labels = Object.keys(map);
    const data = Object.values(map);

    if(data.length === 0) {
        ctx.style.display = 'none';
        return;
    }
    ctx.style.display = 'block';

    quickPieChartInst = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels,
            datasets: [{
                data,
                backgroundColor: ['#3b82f6', '#8b5cf6', '#ef4444', '#10b981', '#f59e0b', '#64748b'],
                borderWidth: 0,
                hoverOffset: 4
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { position: 'right' } },
            cutout: '70%'
        }
    });
}

function renderCharts(summaryData) {
    const labels = summaryData.map(d => d.category || 'Uncategorized');
    const data = summaryData.map(d => d.total);
    const bgColors = ['#3b82f6', '#8b5cf6', '#ef4444', '#10b981', '#f59e0b', '#64748b'];

    // Pie Chart
    const pieCtx = document.getElementById('monthlyPieChart');
    if (monthlyPieChartInst) monthlyPieChartInst.destroy();
    monthlyPieChartInst = new Chart(pieCtx, {
        type: 'pie',
        data: {
            labels,
            datasets: [{ data, backgroundColor: bgColors, borderWidth: 0 }]
        },
        options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
    });

    // Bar Chart
    const barCtx = document.getElementById('monthlyBarChart');
    if (monthlyBarChartInst) monthlyBarChartInst.destroy();
    monthlyBarChartInst = new Chart(barCtx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Category Total (₹)',
                data,
                backgroundColor: bgColors,
                borderRadius: 4
            }]
        },
        options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } } } }
    });
}

function renderAllMonthsChart(data) {
    const labels = data.map(d => d.month);
    const totals = data.map(d => d.total);
    
    const ctx = document.getElementById('allMonthsChart');
    if (allMonthsChartInst) allMonthsChartInst.destroy();
    
    const isLight = document.body.classList.contains('light-theme');
    const gridColor = isLight ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    
    allMonthsChartInst = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'Total Expenses (₹)',
                data: totals,
                borderColor: '#3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                borderWidth: 2,
                fill: true,
                tension: 0.3,
                pointBackgroundColor: '#3b82f6',
                pointRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'top' } },
            scales: {
                y: { beginAtZero: true, grid: { color: gridColor } },
                x: { grid: { color: gridColor } }
            }
        }
    });
}
