import { getDatabase, ref as firebaseRef, onValue as firebaseOnValue, push as firebasePush, set as firebaseSet, remove as firebaseRemove } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

// Initialize Firebase (assuming firebaseApp and firebaseDB are exposed globally from admin.html)
const db = window.firebaseDB || getDatabase();

// DOM Elements
const addCategoryForm = document.getElementById('add-category-form');
const categoryNameInput = document.getElementById('category-name');
const currentCategoriesList = document.getElementById('current-categories');

const addContestantForm = document.getElementById('add-contestant-form');
const contestantNameInput = document.getElementById('contestant-name');
const contestantLevelInput = document.getElementById('contestant-level');
const contestantCategorySelect = document.getElementById('contestant-category');
const contestantImageInput = document.getElementById('contestant-image');

const pendingApplicationsList = document.getElementById('pending-applications-list');
const approvedContestantsList = document.getElementById('approved-contestants-list');

const totalVotesSpan = document.getElementById('total-votes');
const totalRevenueSpan = document.getElementById('total-revenue');
const transactionsBody = document.getElementById('transactions-body');
const totalContestantsSpan = document.getElementById('total-contestants'); // New stat card
const totalTransactionsSpan = document.getElementById('total-transactions'); // New stat card
const transactionSearchInput = document.getElementById('transaction-search'); // New search input
const transactionStatusFilter = document.getElementById('transaction-status-filter'); // New filter dropdown
const deleteAllTransactionsBtn = document.getElementById('delete-all-transactions-btn');

// Login Elements
const loginSection = document.getElementById('admin-login');
const dashboardSection = document.getElementById('admin-dashboard');
const loginForm = document.getElementById('login-form');
const passwordInput = document.getElementById('admin-password');
const ADMIN_PASSWORD = "220099";
const loginStatus = document.getElementById('login-status');
let contestantsData = {}; // Global store for exports

let categoriesCache = {};

// Image Modal Elements
const imageModal = document.getElementById('image-modal');
const fullImage = document.getElementById('full-image');
const closeImageModalBtn = document.querySelector('.close-image-modal');

// --- Login Logic ---
const performLogin = (animate = true) => {
    sessionStorage.setItem('adminLoggedIn', 'true'); // Store login state
    
    if (!animate) {
        loginSection.style.display = 'none';
        dashboardSection.style.display = 'block';
        loadCategoriesForAdmin();
        loadPendingApplications();
        loadContestantsForAdmin();
        loadStatistics();
        loadTransactions();
        return;
    }

    if (loginStatus) {
        loginStatus.textContent = "Access Granted! Opening Dashboard...";
        loginStatus.className = "login-status success";
    }

    // Perception delay for premium feel
    setTimeout(() => {
        loginSection.style.opacity = '0';
        loginSection.style.transform = 'translateY(-20px)';
        loginSection.style.transition = 'all 0.4s ease';

        setTimeout(() => {
            loginSection.style.display = 'none';
            dashboardSection.style.display = 'block';
            dashboardSection.classList.add('fade-in');
            
            loadCategoriesForAdmin();
            loadPendingApplications();
            loadContestantsForAdmin();
            loadStatistics();
            loadTransactions();
        }, 400);
    }, 800);
};

// --- Login Handlers ---
loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (passwordInput.value === ADMIN_PASSWORD) {
        performLogin(true); // Animate for manual login
    } else {
        if (loginStatus) {
            loginStatus.textContent = "Invalid Security Code";
            loginStatus.className = "login-status error";
        }
        passwordInput.value = '';
    }
});

// Auto-navigate once password is entered correctly
passwordInput.addEventListener('input', () => {
    if (passwordInput.value === ADMIN_PASSWORD) {
        performLogin(true); // Animate for manual login
    }
});

// Check session on page load
document.addEventListener('DOMContentLoaded', () => {
    if (sessionStorage.getItem('adminLoggedIn') === 'true') {
        performLogin(false); // Do not animate for session-based login
    }
});

// --- Admin Functions ---

// Add Category
addCategoryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const categoryName = categoryNameInput.value.trim();
    if (categoryName) {
        try {
            await firebasePush(firebaseRef(db, 'categories'), { name: categoryName });
            alert('Category added successfully!');
            categoryNameInput.value = '';
        } catch (error) {
            console.error('Error adding category:', error);
            alert('Failed to add category.');
        }
    }
});

// Load Categories for display and contestant form
function loadCategoriesForAdmin() {
    const categoriesRef = firebaseRef(db, 'categories');
    firebaseOnValue(categoriesRef, (snapshot) => {
        currentCategoriesList.innerHTML = '';
        contestantCategorySelect.innerHTML = '<option value="">Select Category</option>';
        const categories = snapshot.val();
        categoriesCache = categories || {};
        if (categories) {
            Object.keys(categories).forEach(categoryId => {
                const category = categories[categoryId];
                // For display list
                const li = document.createElement('li');
                li.innerHTML = `
                    <span>${category.name}</span>
                    <button class="btn-premium delete-cat-btn" data-id="${categoryId}" style="padding: 4px 10px; font-size: 0.75rem; background: #dc3545; min-width: auto; width: auto; box-shadow: none;">Delete</button>
                `;
                currentCategoriesList.appendChild(li);

                // For contestant form select
                const option = document.createElement('option');
                option.value = categoryId;
                option.textContent = category.name;
                contestantCategorySelect.appendChild(option);
            });

            // Add event listeners for delete buttons
            document.querySelectorAll('.delete-cat-btn').forEach(button => {
                button.addEventListener('click', (e) => deleteCategory(e.target.dataset.id));
            });
        }
    });
}

async function deleteCategory(categoryId) {
    // Check if any contestant is in this category using contestantsData cache
    const hasContestants = Object.values(contestantsData).some(c => c.categoryId === categoryId);
    
    let message = 'Are you sure you want to permanently delete this category?';
    if (hasContestants) {
        message = 'Warning: This category currently contains contestants. Deleting it will leave them without a category (Unknown/Loading). Proceed?';
    }

    if (confirm(message)) {
        try {
            await firebaseRemove(firebaseRef(db, `categories/${categoryId}`));
            alert('Category deleted successfully.');
        } catch (error) {
            console.error('Error deleting category:', error);
            alert('Failed to delete category.');
        }
    }
}

// Add Contestant
addContestantForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = contestantNameInput.value.trim();
    const level = contestantLevelInput.value.trim();
    const categoryId = contestantCategorySelect.value;
    const imageFile = contestantImageInput.files[0];

    if (!name || !level || !categoryId || !imageFile) {
        alert('Please fill all contestant details and upload an image.');
        return;
    }

    try {
        // 1. Upload image to Cloudinary via backend
        const formData = new FormData();
        formData.append('image', imageFile);

        const uploadResponse = await fetch('/upload-image', {
            method: 'POST',
            body: formData
        });
        const uploadData = await uploadResponse.json();

        if (!uploadData.success) {
            throw new Error(uploadData.message || 'Image upload failed.');
        }
        const imageUrl = uploadData.imageUrl;

        // 2. Add contestant to Firebase
        const newContestantRef = firebasePush(firebaseRef(db, 'contestants'));
        const firebaseId = newContestantRef.key;
        const year = new Date().getFullYear();
        const sequence = Date.now().toString().slice(-3);
        const displayId = `POLSA-AWARD${year}/${sequence}`;

        await firebaseSet(newContestantRef, {
            id: firebaseId,
            displayId: displayId,
            name: name,
            level: level,
            categoryId: categoryId,
            imageUrl: imageUrl,
            votes: 0,
            status: "approved",
            createdAt: new Date().toISOString()
        });

        alert('Contestant added successfully!');
        addContestantForm.reset();
    } catch (error) {
        console.error('Error adding contestant:', error);
        alert('Failed to add contestant: ' + error.message);
    }
});

// Load Pending Applications
function loadPendingApplications() {
    const applicationsRef = firebaseRef(db, 'applications');
    firebaseOnValue(applicationsRef, (snapshot) => {
        pendingApplicationsList.innerHTML = '';
        const applications = snapshot.val();
        if (applications) {
            Object.keys(applications).forEach(appId => {
                const appData = applications[appId];
                const appDiv = document.createElement('div');
                appDiv.classList.add('application-card');
                appDiv.innerHTML = `
                    <div style="flex: 1;">
                        <h4 style="margin: 0 0 5px 0;">${appData.name}</h4>
                        <p style="margin: 0; color: var(--text-muted); font-size: 0.85rem;">${appData.level} | ${appData.categoryName}</p>
                        <p style="margin: 5px 0 0 0; font-weight: 600;">WhatsApp: <a href="https://wa.me/${appData.whatsapp.replace(/\D/g,'')}" target="_blank" style="color: var(--primary-teal);">${appData.whatsapp}</a></p>
                    </div>
                    <img src="${appData.imageUrl || 'https://via.placeholder.com/100'}" alt="${appData.name}" class="viewable-img" style="width: 70px; height: 70px; border-radius: 8px; object-fit: cover; cursor: pointer;">
                    <div style="display: flex; gap: 10px;">
                        <button class="btn-premium approve-btn" data-id="${appId}" style="padding: 10px 15px; font-size: 0.8rem;">Approve</button>
                        <button class="btn-premium reject-btn" data-id="${appId}" style="padding: 10px 15px; font-size: 0.8rem; background: #dc3545;">Reject</button>
                    </div>
                `;
                pendingApplicationsList.appendChild(appDiv);
            });

            document.querySelectorAll('.approve-btn').forEach(button => {
                button.addEventListener('click', (e) => approveApplication(e.target.dataset.id, applications[e.target.dataset.id]));
            });
            document.querySelectorAll('.reject-btn').forEach(button => {
                button.addEventListener('click', (e) => rejectApplication(e.target.dataset.id));
            });
            document.querySelectorAll('.viewable-img').forEach(img => {
                img.addEventListener('click', () => openImageModal(img.src));
            });
        } else {
            pendingApplicationsList.innerHTML = '<p>No pending applications.</p>';
        }
    });
}

// Load Approved Contestants (Approved applicants)
function loadContestantsForAdmin() {
    const contestantsRef = firebaseRef(db, 'contestants');
    firebaseOnValue(contestantsRef, (snapshot) => {
        approvedContestantsList.innerHTML = '';
        const contestants = snapshot.val();
        contestantsData = contestants || {}; // Store for export
        if (contestants) {
            Object.keys(contestants).forEach(contestantId => {
                const contestant = contestants[contestantId];
                const categoryName = categoriesCache[contestant.categoryId] ? categoriesCache[contestant.categoryId].name : 'Loading...';
                
                const conDiv = document.createElement('div');
                conDiv.classList.add('application-card');
                conDiv.innerHTML = `
                    <div style="flex: 1;">
                        <h4 style="margin: 0 0 2px 0;">${contestant.name}</h4>
                        <p style="margin: 0 0 5px 0; color: var(--primary-teal); font-size: 0.8rem; font-weight: 600;">ID: ${contestant.displayId || 'N/A'}</p>
                        <p style="margin: 0; color: var(--text-muted); font-size: 0.85rem;">${contestant.level} | ${categoryName}</p>
                        <p style="margin: 5px 0 0 0; font-weight: 600; color: var(--primary-emerald);">Votes: ${contestant.votes || 0}</p>
                    </div>
                    <img src="${contestant.imageUrl || 'https://via.placeholder.com/100'}" alt="${contestant.name}" class="viewable-img" style="width: 70px; height: 70px; border-radius: 8px; object-fit: cover; cursor: pointer;">
                    <div style="display: flex; gap: 10px;">
                        <button class="btn-premium delete-btn" data-id="${contestantId}" style="padding: 10px 15px; font-size: 0.8rem; background: #dc3545;">Delete</button>
                    </div>
                `;
                approvedContestantsList.appendChild(conDiv);
            });

            document.querySelectorAll('#approved-contestants-list .delete-btn').forEach(button => {
                button.addEventListener('click', (e) => deleteContestant(e.target.dataset.id));
            });
            document.querySelectorAll('#approved-contestants-list .viewable-img').forEach(img => {
                img.addEventListener('click', () => openImageModal(img.src));
            });
        } else {
            approvedContestantsList.innerHTML = '<p>No approved contestants found.</p>';
        }
    });
}

// Image Modal Functions
function openImageModal(src) {
    fullImage.src = src;
    imageModal.style.display = 'flex';
}

function closeImageModal() {
    imageModal.style.display = 'none';
}

closeImageModalBtn.addEventListener('click', closeImageModal);
imageModal.addEventListener('click', (e) => {
    if (e.target === imageModal) closeImageModal();
});

async function approveApplication(appId, appData) {
    try {
        // Generate Dual IDs
        const newContestantRef = firebasePush(firebaseRef(db, 'contestants'));
        const firebaseId = newContestantRef.key;
        const year = new Date().getFullYear();
        const sequence = Date.now().toString().slice(-3);
        const displayId = `POLSA-AWARD${year}/${sequence}`;

        // Move to contestants node
        await firebaseSet(newContestantRef, {
            id: firebaseId,
            displayId: displayId,
            name: appData.name,
            level: appData.level,
            categoryId: appData.categoryId,
            imageUrl: appData.imageUrl,
            votes: 0,
            status: "approved",
            createdAt: new Date().toISOString()
        });
        // Remove from applications
        await firebaseRemove(firebaseRef(db, `applications/${appId}`));
        alert(`Application approved successfully!\nDisplay ID: ${displayId}`);
    } catch (error) {
        console.error('Error approving application:', error);
        alert('Failed to approve application.');
    }
}

async function rejectApplication(appId) {
    if (confirm('Are you sure you want to reject this application?')) {
        try {
            await firebaseRemove(firebaseRef(db, `applications/${appId}`));
            alert('Application rejected.');
        } catch (error) {
            console.error('Error rejecting application:', error);
            alert('Failed to reject application.');
        }
    }
}

async function deleteContestant(contestantId) {
    if (confirm('Are you sure you want to permanently delete this contestant? This will also remove their total votes.')) {
        try {
            await firebaseRemove(firebaseRef(db, `contestants/${contestantId}`));
            alert('Contestant deleted successfully.');
        } catch (error) {
            console.error('Error deleting contestant:', error);
            alert('Failed to delete contestant.');
        }
    }
}

// Export Functions
function exportContestantsCSV() {
    const contestants = Object.values(contestantsData);
    if (contestants.length === 0) return alert("No contestants to export.");

    let csv = "Display ID,Name,Level,Category,Votes\n";
    contestants.forEach(c => {
        const categoryName = categoriesCache[c.categoryId] ? categoriesCache[c.categoryId].name : 'Unknown';
        csv += `"${c.displayId || 'N/A'}","${c.name}","${c.level}","${categoryName}",${c.votes || 0}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "POLSA_Contestants.csv");
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function exportContestantsPDF() {
    const contestants = Object.values(contestantsData);
    if (contestants.length === 0) return alert("No contestants to export.");

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text("POLSA AWARD - Approved Contestants", 14, 20);
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 30);

    const tableRows = contestants.map(c => [
        c.displayId || 'N/A',
        c.name,
        c.level,
        categoriesCache[c.categoryId] ? categoriesCache[c.categoryId].name : 'Unknown',
        c.votes || 0
    ]);

    doc.autoTable({
        head: [['ID', 'Name', 'Level', 'Category', 'Votes']],
        body: tableRows,
        startY: 35,
        theme: 'grid',
        headStyles: { fillColor: [15, 157, 88] }
    });

    doc.save("POLSA_Contestants.pdf");
}

// Event Listeners for Exports
document.getElementById('export-csv-btn').addEventListener('click', exportContestantsCSV);
document.getElementById('export-pdf-btn').addEventListener('click', exportContestantsPDF);

// View Total Votes and Revenue
function loadStatistics() { // Updated to include new stat cards
    const contestantsRef = firebaseRef(db, 'contestants');
    firebaseOnValue(contestantsRef, (snapshot) => {
        const contestants = snapshot.val();
        let totalVotes = 0;
        let contestantCount = 0;
        if (contestants) {
            contestantCount = Object.keys(contestants).length;
            Object.values(contestants).forEach(contestant => { // Iterate over values, not keys
                totalVotes += (contestant.votes || 0);
            });
        }
        totalVotesSpan.textContent = totalVotes.toLocaleString();
        totalRevenueSpan.textContent = `₦${(totalVotes * 100).toLocaleString('en-NG')}`; // ₦100 per vote
        totalContestantsSpan.textContent = contestantCount.toLocaleString();
    });

    const transactionsRef = firebaseRef(db, 'transactions');
    firebaseOnValue(transactionsRef, (snapshot) => {
        const transactions = snapshot.val();
        let transactionCount = 0;
        if (transactions) {
            transactionCount = Object.keys(transactions).length;
        }
        totalTransactionsSpan.textContent = transactionCount.toLocaleString();
    });
}

// View Transactions (Modified to accept search and filter parameters)
function loadTransactions(searchText = '', filterStatus = 'all') {
    const transactionsRef = firebaseRef(db, 'transactions');
    firebaseOnValue(transactionsRef, (snapshot) => {
        transactionsBody.innerHTML = '';
        const transactions = snapshot.val();
        if (transactions) {
            let allTransactions = Object.values(transactions);

            // Filter by search text
            if (searchText) {
                const lowerCaseSearchText = searchText.toLowerCase();
                allTransactions = allTransactions.filter(transaction =>
                    (transaction.reference && transaction.reference.toLowerCase().includes(lowerCaseSearchText)) ||
                    (transaction.contestantName && transaction.contestantName.toLowerCase().includes(lowerCaseSearchText)) ||
                    (transaction.email && transaction.email.toLowerCase().includes(lowerCaseSearchText))
                );
            }

            // Filter by status
            if (filterStatus !== 'all') {
                allTransactions = allTransactions.filter(transaction => transaction.status === filterStatus);
            }

            // Sort by date (newest first)
            const sortedTransactions = allTransactions.sort((a, b) => {
                // Use createdAt for sorting, as paidAt might be null for failed transactions
                return new Date(b.createdAt) - new Date(a.createdAt);
            });

            sortedTransactions.forEach(transaction => {
                const tr = document.createElement('tr');
                const date = transaction.createdAt ? new Date(transaction.createdAt).toLocaleDateString() : 'N/A';
                const status = transaction.status || 'failed';
                const statusClass = status === 'success' ? 'badge-success' : (status === 'cancelled' ? 'badge-cancelled' : 'badge-failed');
                tr.innerHTML = `
                    <td><code style="color:var(--primary-teal)">${transaction.reference}</code></td>
                    <td>${transaction.contestantName || 'N/A'}<br><small style="color:var(--text-muted)">${transaction.displayId || 'N/A'}</small></td>
                    <td>${transaction.votes}</td>
                    <td>₦${transaction.amount.toLocaleString()}</td>
                    <td>${transaction.email || 'N/A'}</td>
                    <td><span class="badge ${statusClass}">${status.toUpperCase()}</span></td>
                    <td>${date}</td>
                `;
                transactionsBody.appendChild(tr);
            });
        } else {
            transactionsBody.innerHTML = '<tr><td colspan="7">No transactions recorded yet.</td></tr>';
        }
    });
}

// Add event listeners for search and filter
transactionSearchInput.addEventListener('input', () => {
    loadTransactions(transactionSearchInput.value, transactionStatusFilter.value);
});

transactionStatusFilter.addEventListener('change', () => {
    loadTransactions(transactionSearchInput.value, transactionStatusFilter.value);
});

// --- Maintenance Functions ---
if (deleteAllTransactionsBtn) {
    deleteAllTransactionsBtn.addEventListener('click', async () => {
        const firstConfirm = confirm("⚠️ DANGER ZONE: Are you sure you want to permanently delete ALL transaction history? This action cannot be undone.");
        if (firstConfirm) {
            const secondConfirm = prompt("This action is IRREVERSIBLE. To proceed, please type 'DELETE ALL' in the box below:");
            if (secondConfirm === 'DELETE ALL') {
                try {
                    await firebaseRemove(firebaseRef(db, 'transactions'));
                    alert('Success: Transaction history has been wiped.');
                    // loadTransactions is already watching the ref, so it will update automatically
                } catch (error) {
                    console.error('Error clearing transactions:', error);
                    alert('Error: Failed to clear database records. Check console for details.');
                }
            } else if (secondConfirm !== null) {
                alert('Verification failed. Action cancelled.');
            }
        }
    });
}
