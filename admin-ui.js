// Admin Panel Integration Logic
const API_BASE_URL = 'http://localhost:3000'; // Match your application.js config

/**
 * Handles the submission of the contestant approval form.
 * Sends data to the /approve-contestant endpoint to generate dual IDs.
 */
async function handleApproveContestant(event) {
    event.preventDefault();
    
    const form = event.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    
    // Capture form values
    const payload = {
        name: document.getElementById('admin-contestant-name').value,
        imageUrl: document.getElementById('admin-contestant-image').value,
        categoryId: document.getElementById('admin-category-id').value,
        level: document.getElementById('admin-contestant-level').value
    };

    // UI Feedback: Loading state
    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Processing Approval...';

    try {
        const response = await fetch(`${API_BASE_URL}/approve-contestant`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
        });

        const result = await response.json();

        if (result.success) {
            alert(`✅ Contestant Approved!\n\nDisplay ID: ${result.displayId}\nInternal ID: ${result.internalId}`);
            form.reset();
            // If you have a function to refresh the contestant list, call it here
            if (typeof refreshContestantTable === 'function') refreshContestantTable();
        } else {
            alert(`❌ Approval failed: ${result.message}`);
        }
    } catch (error) {
        console.error('Error in approval request:', error);
        alert('Backend server connection failed. Ensure your server is running.');
    } finally {
        // Reset UI state
        submitBtn.disabled = false;
        submitBtn.textContent = originalText;
    }
}