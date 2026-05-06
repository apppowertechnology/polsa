import { getDatabase, ref, onValue, push } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-database.js";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-storage.js";

// Initialize Firebase (assuming firebaseApp, firebaseDB, firebaseStorage are exposed globally from application.html)
const app = window.firebaseApp;
const db = window.firebaseDB;
const storage = window.firebaseStorage;
const { ref: firebaseRef, onValue: firebaseOnValue, push: firebasePush, storageRef: firebaseStorageRef, uploadBytes: firebaseUploadBytes, getDownloadURL: firebaseGetDownloadURL } = window.firebaseRefs;

// DOM Elements
const applicationForm = document.getElementById('contestant-application-form');
const applicantNameInput = document.getElementById('applicant-name');
const applicantLevelInput = document.getElementById('applicant-level');
const applicantWhatsappInput = document.getElementById('applicant-whatsapp');
const applicantCategorySelect = document.getElementById('applicant-category');
const applicantImageInput = document.getElementById('applicant-image');
const submitBtn = document.getElementById('submit-btn');
const formFeedback = document.getElementById('form-feedback');

// Load Categories for the application form
function loadCategoriesForApplication() {
    const categoriesRef = firebaseRef(db, 'categories');
    firebaseOnValue(categoriesRef, (snapshot) => {
        applicantCategorySelect.innerHTML = '<option value="">Select Category</option>';
        const categories = snapshot.val();
        if (categories) {
            Object.keys(categories).forEach(categoryId => {
                const category = categories[categoryId];
                const option = document.createElement('option');
                option.value = categoryId;
                option.textContent = category.name;
                applicantCategorySelect.appendChild(option);
            });
        }
    });
}

// Handle Application Form Submission
applicationForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = applicantNameInput.value.trim();
    const level = applicantLevelInput.value.trim();
    const whatsapp = applicantWhatsappInput.value.trim();
    const categoryId = applicantCategorySelect.value;
    const categoryName = applicantCategorySelect.options[applicantCategorySelect.selectedIndex].text;
    const imageFile = applicantImageInput.files[0];

    if (!name || !level || !whatsapp || !categoryId || !imageFile) {
        alert('Please fill all fields and upload an image.');
        return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Processing...';
    formFeedback.style.display = 'block';
    formFeedback.innerHTML = `<p style="color: var(--primary-emerald);">Uploading profile image...</p>`;

    try {
        // 1. Upload image to Cloudinary (using Firebase Storage as an intermediary or direct Cloudinary unsigned upload)
        // For simplicity and direct client-side upload, we'll use Firebase Storage here,
        // and then the admin can approve it, which might involve moving the image to Cloudinary
        // or just using the Firebase Storage URL.
        // The prompt specifically mentioned Cloudinary for image uploads, so let's adapt.
        // For user applications, an unsigned upload to Cloudinary is appropriate.
        // This would typically involve a direct call to Cloudinary's upload API from the frontend.
        // However, the prompt also says "Use Cloudinary to upload contestant images and store the returned image URL in Firebase."
        // And for admin, "Upload images (Cloudinary)".
        // Let's assume for user applications, we can directly upload to Cloudinary using an unsigned preset.
        // This requires a Cloudinary unsigned upload preset named "POLSA AWARD".

        const formData = new FormData();
        formData.append('file', imageFile);
        formData.append('upload_preset', 'POLSA AWARD'); // Ensure this unsigned preset exists in Cloudinary

        const cloudinaryResponse = await fetch(`https://api.cloudinary.com/v1_1/${'dtgklvqgh'}/image/upload`, { // Replace 'dtgklvqgh' with your Cloudinary Cloud Name
            method: 'POST',
            body: formData
        });
        const cloudinaryData = await cloudinaryResponse.json();

        if (cloudinaryData.secure_url) {
            const imageUrl = cloudinaryData.secure_url;

            // 2. Save application details to Firebase 'applications' node
            await firebasePush(firebaseRef(db, 'applications'), {
                name: name,
                level: level,
                whatsapp: whatsapp,
                categoryId: categoryId,
                categoryName: categoryName,
                imageUrl: imageUrl,
                status: 'pending', // Mark as pending for admin approval
                submittedAt: new Date().toISOString()
            });

            formFeedback.innerHTML = `<p style="color: var(--primary-emerald); font-weight: bold;">Application submitted successfully! Redirecting...</p>`;
            applicationForm.reset();
            setTimeout(() => window.location.href = 'index.html', 2500);
        } else {
            throw new Error(cloudinaryData.error?.message || 'Cloudinary upload failed.');
        }
    } catch (error) {
        console.error('Error submitting application:', error);
        alert('Failed to submit application: ' + error.message);
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Application';
        formFeedback.style.display = 'none';
    }
});

// Initial load
document.addEventListener('DOMContentLoaded', loadCategoriesForApplication);