import { getDatabase, ref, onValue, update, push, serverTimestamp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";

// Initialize Firebase (assuming firebaseApp and firebaseDB are exposed globally from index.html)
const app = window.firebaseApp;
const db = window.firebaseDB;
const { ref: firebaseRef, onValue: firebaseOnValue, update: firebaseUpdate, push: firebasePush, serverTimestamp: firebaseServerTimestamp } = window.firebaseRefs;

// Paystack Public Key
const PAYSTACK_PUBLIC_KEY = "pk_test_7b888cc4b540ac133b1e7beebf8e7dcadb97c439";

// Update this to your actual server URL (e.g., https://your-app.herokuapp.com)
const API_BASE_URL = 'http://localhost:3000'; 

// DOM Elements
const categoriesContainer = document.getElementById('categories-container');
const contestantsContainer = document.getElementById('contestants-container');
const categorySelectionSection = document.getElementById('category-selection');
const contestantDisplaySection = document.getElementById('contestant-display');
const selectedCategoryName = document.getElementById('selected-category-name');
const backToCategoriesButton = document.getElementById('back-to-categories');

const votingModal = document.getElementById('voting-modal');
const closeModalButton = votingModal.querySelector('.close-button');
const modalContestantName = document.getElementById('modal-contestant-name');
const customVotesInput = document.getElementById('custom-votes');
const voterEmailInput = document.getElementById('voter-email');
const totalAmountSpan = document.getElementById('total-amount');
const payButton = document.getElementById('pay-button');

let currentContestant = null;
let currentVotes = 0;
let currentAmount = 0;
const leaderboardContainer = document.getElementById('leaderboard-container');
let allContestantsInCategory = [];
const contestantSearchInput = document.getElementById('contestant-search');

// --- Firebase Data Loading ---

// Load Categories
function loadCategories() {
    const categoriesRef = firebaseRef(db, 'categories');
    firebaseOnValue(categoriesRef, (snapshot) => {
        categoriesContainer.innerHTML = ''; // Clear previous categories
        const categories = snapshot.val();
        if (categories) {
            Object.keys(categories).forEach(categoryId => {
                const category = categories[categoryId];
                const categoryCard = document.createElement('a'); // Changed to 'a' for better semantic and clickability
                categoryCard.classList.add('category-card');
                categoryCard.dataset.id = categoryId;
                categoryCard.innerHTML = `<h3>${category.name.toUpperCase()}</h3>`;
                categoryCard.addEventListener('click', () => showContestants(categoryId, category.name));
                categoriesContainer.appendChild(categoryCard);
            });
        } else {
            categoriesContainer.innerHTML = '<p>No categories available yet.</p>';
        }
    });
}

// Show Contestants for a selected category
function showContestants(categoryId, categoryName) {
    categorySelectionSection.classList.add('fade-out');
    
    setTimeout(() => {
        categorySelectionSection.style.display = 'none';
        categorySelectionSection.classList.remove('fade-out');
        
        contestantDisplaySection.style.display = 'block';
        contestantDisplaySection.classList.add('fade-in');
        
        selectedCategoryName.textContent = categoryName;
        contestantsContainer.innerHTML = '<p>Loading contestants...</p>';

        const contestantsRef = firebaseRef(db, 'contestants');
        firebaseOnValue(contestantsRef, (snapshot) => {
            const contestants = snapshot.val();
            allContestantsInCategory = [];
            if (contestants) {
                Object.keys(contestants).forEach(contestantId => {
                    const contestant = { ...contestants[contestantId], id: contestantId };
                    if (contestant.categoryId === categoryId) {
                        allContestantsInCategory.push(contestant);
                    }
                });
            }
            filterAndRenderContestants();
        });
        
        setTimeout(() => contestantDisplaySection.classList.remove('fade-in'), 400);
    }, 300);
}

function filterAndRenderContestants() {
    const searchTerm = contestantSearchInput.value.toLowerCase();
    const filtered = allContestantsInCategory.filter(c => 
        c.name.toLowerCase().includes(searchTerm)
    );
    renderContestantsList(filtered);
}

function renderContestantsList(contestants) {
    contestantsContainer.innerHTML = '';
    if (contestants.length > 0) {
        contestants.forEach(contestant => {
            const contestantCard = document.createElement('div');
            contestantCard.classList.add('p-card');
            contestantCard.innerHTML = `
                <div style="overflow: hidden; border-radius: 50%; width: 140px; height: 140px; margin: 0 auto 20px;">
                    <img src="${contestant.imageUrl || 'https://via.placeholder.com/140'}" alt="${contestant.name}" class="contestant-img" style="margin-bottom: 0;">
                </div>
                <h3 style="margin-bottom: 2px; color: var(--text-main); font-size: 1.3rem; font-weight: 700;">${contestant.name}</h3>
                <p style="color: var(--primary-teal); font-size: 0.85em; font-weight: 600; margin-bottom: 8px;">ID: ${contestant.displayId || 'N/A'}</p>
                <p style="color: var(--text-muted); font-size: 0.9em;">Level: ${contestant.level}</p>
                <p style="font-weight: 800; color: var(--primary-emerald); font-size: 1.2em; margin-top: 10px;">Votes: <span id="votes-${contestant.id}">${contestant.votes || 0}</span></p>
                <button class="btn-premium" data-contestant-id="${contestant.id}" style="margin-top: 20px; width: 100%; font-size: 0.95rem;">Cast Vote</button>
            `;
            contestantsContainer.appendChild(contestantCard);
        });

        document.querySelectorAll('.p-card .btn-premium').forEach(button => {
            button.addEventListener('click', (event) => {
                const contestantId = event.target.dataset.contestantId;
                const contestant = contestants.find(c => c.id === contestantId);
                if (contestant) {
                    openVotingModal(contestantId, contestant.name, contestant.displayId);
                }
            });
        });
    } else {
        contestantsContainer.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 40px 0;">No contestants found matching your search.</p>';
    }
}

contestantSearchInput.addEventListener('input', filterAndRenderContestants);

// --- Voting Modal Logic ---

function openVotingModal(contestantId, contestantName, displayId) {
    currentContestant = { id: contestantId, name: contestantName, displayId: displayId };
    modalContestantName.textContent = contestantName;
    voterEmailInput.value = '';
    customVotesInput.value = '';
    customVotesInput.placeholder = 'Custom Votes (e.g., 200)';
    currentVotes = 0;
    currentAmount = 0;
    updateTotalAmount();
    votingModal.style.display = 'flex';
}

function closeVotingModal() {
    votingModal.style.display = 'none';
    currentContestant = null;
}

function updateTotalAmount() {
    totalAmountSpan.textContent = `₦${currentAmount.toLocaleString('en-NG')}`; // Format as Naira
}

customVotesInput.addEventListener('input', () => {
    const votes = parseInt(customVotesInput.value);
    if (!isNaN(votes) && votes > 0) {
        currentVotes = votes;
        currentAmount = currentVotes * 100;
    } else {
        currentVotes = 0;
        currentAmount = 0;
    }
    updateTotalAmount();
});

payButton.addEventListener('click', () => {
    const email = voterEmailInput.value.trim();

    if (!currentContestant || !currentContestant.id || currentVotes <= 0 || !email) {
        alert('Please provide your email, select a contestant and number of votes.');
        return;
    }

    console.log("Preparing payment for contestantId:", currentContestant.id);

    if (!email.includes('@')) {
        alert('Please enter a valid email address.');
        return;
    }

    // UI Feedback
    payButton.disabled = true;
    payButton.textContent = "Verifying contestant...";

    // Initialize Paystack Payment
    PaystackPop.setup({
        key: PAYSTACK_PUBLIC_KEY,
        email: email,
        amount: currentAmount * 100, // Amount in kobo
        metadata: {
            custom_fields: [
                { display_name: "Contestant Name", variable_name: "contestant_name", value: currentContestant.name },
                { display_name: "ID", variable_name: "contestant_display_id", value: currentContestant.displayId || 'N/A' },
                { display_name: "Votes", variable_name: "votes", value: String(currentVotes) }
            ]
        },
        ref: generatePaystackReference(), // Generate a unique reference
        onClose: function() {
            alert('Payment window closed.');
        },
        callback: function(response) {
            const reference = response.reference;
            
            const contestantId = currentContestant.id;
            const votesSent = currentVotes;
            const contestantName = currentContestant.name;

            console.log("Sending contestantId:", contestantId);
            // Update UI to loading state
            payButton.disabled = true;
            payButton.textContent = "Verifying Payment...";

            // Send reference to backend for verification
            fetch(`${API_BASE_URL}/verify-payment`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    reference: reference,
                    contestantId: String(contestantId),
                    votes: Number(votesSent), 
                    amount: Number(currentAmount),
                    email: email,
                    name: String(contestantName)
                }),
            })
            .then(async res => {
                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.message || `Server error: ${res.status}`);
                }
                return data;
            })
            .then(data => {
                if (data.success) {
                    // Display Visual Receipt
                    const modalContent = votingModal.querySelector('.modal-content');
                    modalContent.innerHTML = `
                        <div style="text-align: center; padding: 10px; animation: fadeIn 0.4s ease;">
                            <div style="font-size: 60px; color: var(--primary-emerald); margin-bottom: 20px; animation: scaleUp 0.3s ease;">✓</div>
                            <h2 style="color: var(--primary-emerald); margin-bottom: 10px; font-weight: 800;">Thank You for Voting!</h2>
                            <p style="color: var(--text-muted); margin-bottom: 25px; font-size: 1.1em;">Your support for <strong>${contestantName}</strong> (${currentContestant.displayId || 'N/A'}) has been successfully recorded.</p>
                            <div style="background: rgba(15, 157, 88, 0.05); border: 1px solid rgba(15, 157, 88, 0.2); padding: 20px; border-radius: 16px; margin-bottom: 30px; text-align: left;">
                                <p style="margin: 0 0 8px 0; font-size: 0.9em; color: var(--text-muted);"><strong>Transaction Reference:</strong><br><code style="color: var(--primary-teal); word-break: break-all;">${reference}</code></p>
                                <p style="margin: 0; font-size: 0.9em; color: var(--text-muted);"><strong>Votes Cast:</strong> <span style="color: var(--primary-emerald); font-weight: 700;">${votesSent}</span></p>
                            </div>
                            <button class="btn-premium" onclick="window.location.reload()" style="width: 100%;">Close & Refresh</button>
                        </div>
                    `;
                } else {
                    // Display Failure Details
                    const modalContent = votingModal.querySelector('.modal-content');
                    modalContent.innerHTML = `
                        <div style="text-align: center; padding: 10px; animation: fadeIn 0.4s ease;">
                            <div style="font-size: 60px; color: #ef4444; margin-bottom: 20px; animation: scaleUp 0.3s ease;">✕</div>
                            <h2 style="color: #ef4444; margin-bottom: 10px; font-weight: 800;">Verification Failed</h2>
                            <p style="color: var(--text-muted); margin-bottom: 25px;">We couldn't verify your vote for <strong>${contestantName}</strong>.</p>
                            <div style="background: rgba(239, 68, 68, 0.05); border: 1px solid rgba(239, 68, 68, 0.2); padding: 20px; border-radius: 16px; margin-bottom: 30px; text-align: left;">
                                <p style="margin: 0; font-size: 0.95em; color: #ef4444;"><strong>Reason:</strong> ${data.message}</p>
                            </div>
                            <button class="btn-premium" onclick="window.location.reload()" style="width: 100%; background: #6b7280;">Try Again</button>
                        </div>
                    `;
                }
            })
            .catch(error => {
                console.error('Error verifying payment:', error);
                alert('An error occurred during payment verification: ' + error.message);
            })
            .finally(() => {
                // Reset UI state
                payButton.disabled = false;
                payButton.textContent = "Pay Now";
            });
        }
    }).openIframe();
});

function generatePaystackReference() {
    return 'POLSA_AWARD_' + Date.now() + '_' + Math.random().toString(36).substring(2, 15);
}

// --- Event Listeners ---

backToCategoriesButton.addEventListener('click', () => {
    contestantDisplaySection.classList.add('fade-out');
    setTimeout(() => {
        contestantDisplaySection.style.display = 'none';
        contestantDisplaySection.classList.remove('fade-out');
        categorySelectionSection.style.display = 'block';
        categorySelectionSection.classList.add('fade-in');
        
        contestantSearchInput.value = ''; 
        
        setTimeout(() => categorySelectionSection.classList.remove('fade-in'), 400);
    }, 300);
});

closeModalButton.addEventListener('click', closeVotingModal);
window.addEventListener('click', (event) => {
    if (event.target === votingModal) {
        closeVotingModal();
    }
});

// Initial load
document.addEventListener('DOMContentLoaded', () => {
    loadCategories();
    loadLeaderboard();
});

// Function to load and display leaderboard
function loadLeaderboard() {
    const categoriesRef = firebaseRef(db, 'categories');
    const contestantsRef = firebaseRef(db, 'contestants');

    firebaseOnValue(categoriesRef, (categorySnapshot) => {
        const categories = categorySnapshot.val();
        if (!categories) {
            leaderboardContainer.innerHTML = '<p style="text-align: center; color: var(--text-muted);">No categories available for leaderboard.</p>';
            return;
        }

        firebaseOnValue(contestantsRef, (contestantSnapshot) => {
            const contestants = contestantSnapshot.val();
            leaderboardContainer.innerHTML = ''; // Clear previous leaderboard

            if (!contestants) {
                leaderboardContainer.innerHTML = '<p style="text-align: center; color: var(--text-muted);">No contestants available for leaderboard.</p>';
                return;
            }

            // Group contestants by category
            const contestantsByCategory = {};
            Object.keys(contestants).forEach(contestantId => {
                const contestant = { ...contestants[contestantId], id: contestantId };
                if (contestant.categoryId) {
                    if (!contestantsByCategory[contestant.categoryId]) {
                        contestantsByCategory[contestant.categoryId] = [];
                    }
                    contestantsByCategory[contestant.categoryId].push(contestant);
                }
            });

            // Display leaderboard for each category
            Object.keys(categories).forEach(categoryId => {
                const category = categories[categoryId];
                const categoryContestants = contestantsByCategory[categoryId] || [];

                // Sort contestants by votes in descending order
                categoryContestants.sort((a, b) => (b.votes || 0) - (a.votes || 0));

                const categoryLeaderboardDiv = document.createElement('div');
                categoryLeaderboardDiv.classList.add('leaderboard-category');
                categoryLeaderboardDiv.innerHTML = `
                    <h3 style="text-align: center; color: var(--primary-emerald); margin-top: 40px; margin-bottom: 20px; font-size: 1.8em;">${category.name} Leaderboard</h3>
                    <div class="card-grid" id="leaderboard-grid-${categoryId}"></div>
                `;
                leaderboardContainer.appendChild(categoryLeaderboardDiv);

                const leaderboardGrid = categoryLeaderboardDiv.querySelector(`#leaderboard-grid-${categoryId}`);
                if (categoryContestants.length > 0) {
                    categoryContestants.slice(0, 3).forEach((contestant, index) => { // Display top 3
                        const contestantCard = document.createElement('div');
                        contestantCard.classList.add('p-card');
                        contestantCard.innerHTML = `
                            <img src="${contestant.imageUrl || 'https://via.placeholder.com/140'}" alt="${contestant.name}" class="contestant-img">
                            <h4 style="margin-bottom: 2px; color: var(--text-main); font-size: 1.2em;">${index + 1}. ${contestant.name}</h4>
                            <p style="color: var(--primary-teal); font-size: 0.8em; font-weight: 600; margin-bottom: 5px;">${contestant.displayId || 'N/A'}</p>
                            <p style="color: var(--text-muted); font-size: 0.9em;">${contestant.level}</p>
                            <p style="font-weight: bold; color: var(--primary-emerald); font-size: 1.1em;">Votes: ${contestant.votes || 0}</p>
                        `;
                        leaderboardGrid.appendChild(contestantCard);
                    });
                } else {
                    leaderboardGrid.innerHTML = '<p style="text-align: center; color: var(--text-muted);">No contestants in this category yet.</p>';
                }
            });
        });
    });
}