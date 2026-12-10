
const sizeButtons = document.querySelectorAll('.size-btn');
const selectedSizeText = document.getElementById('selected-size');
const priceDisplay = document.getElementById('price-display');
const addToCartButton = document.getElementById('add-to-cart');
const cartMessage = document.getElementById('cart-message');
const cartToast = document.getElementById('cart-toast');

let toastTimer;

// Size selection
sizeButtons.forEach(button => {
    button.addEventListener('click', () => {
        sizeButtons.forEach(btn => {
            btn.classList.remove('selected');
        });

        button.classList.add('selected');

        const size = Number(button.dataset.size);
        const price = Number(button.dataset.price);

        selectedSizeText.textContent = `Selected size: ${size} ft`;

        priceDisplay.textContent =
            `PKR ${price.toLocaleString('en-PK')}`;
    });
});

// Toast notification
function showCartToast(message) {
    cartMessage.textContent = message;
    cartToast.classList.add('show');

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        cartToast.classList.remove('show');
    }, 3000);
}

// Add to database cart
addToCartButton.addEventListener('click', async () => {
    const selectedButton =
        document.querySelector('.size-btn.selected');

    if (!selectedButton) {
        showCartToast('Please select a size first.');
        return;
    }

    const variantId = Number(selectedButton.dataset.variantId);
    const size = Number(selectedButton.dataset.size);

    addToCartButton.disabled = true;
    addToCartButton.textContent = 'Adding...';

    try {
        const response = await fetch('/cart/api/items', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                variantId,
                quantity: 1
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Unable to add item.');
        }

        showCartToast(`${size} ft fireplace added to cart!`);

    } catch (error) {
        showCartToast(error.message || 'Something went wrong.');
    } finally {
        addToCartButton.disabled = false;
        addToCartButton.textContent = 'Add to Cart';
    }
});

// Product image gallery
const mainProductImage = document.getElementById('main-product-image');
const thumbnailButtons = document.querySelectorAll('.thumbnail-btn');
const modalProductImage = document.getElementById('modal-product-image');

const previousImageButton = document.getElementById('previous-image');
const nextImageButton = document.getElementById('next-image');

let currentImageIndex = 0;

function showGalleryImage(index) {
    if (!thumbnailButtons.length) {
        return;
    }

    // Loop around when reaching the first or last image.
    currentImageIndex =
        (index + thumbnailButtons.length) % thumbnailButtons.length;

    const selectedThumbnail = thumbnailButtons[currentImageIndex];

    const imageSource = selectedThumbnail.dataset.image;
    const imageAlt = selectedThumbnail.dataset.alt;

    if (!imageSource) {
        return;
    }

    mainProductImage.src = imageSource;
    mainProductImage.alt =
        imageAlt || 'FlameLux electric fireplace';

    // Update active thumbnail
    thumbnailButtons.forEach(thumbnail => {
        thumbnail.classList.remove('active');
        thumbnail.setAttribute('aria-pressed', 'false');
    });

    selectedThumbnail.classList.add('active');
    selectedThumbnail.setAttribute('aria-pressed', 'true');

    // Keep enlarged image synchronized
    if (modalProductImage) {
        modalProductImage.src = imageSource;
        modalProductImage.alt =
            imageAlt || 'FlameLux electric fireplace';
    }
}

// Thumbnail clicks
thumbnailButtons.forEach((button, index) => {
    button.addEventListener('click', () => {
        showGalleryImage(index);
    });
});

// Previous arrow
if (previousImageButton) {
    previousImageButton.addEventListener('click', () => {
        showGalleryImage(currentImageIndex - 1);
    });
}

// Next arrow
if (nextImageButton) {
    nextImageButton.addEventListener('click', () => {
        showGalleryImage(currentImageIndex + 1);
    });
}

// Product image modal
const openImageButton = document.getElementById('open-image');
const closeImageButton = document.getElementById('close-image');
const imageModal = document.getElementById('image-modal');

openImageButton.addEventListener('click', () => {
    modalProductImage.src = mainProductImage.src;
    modalProductImage.alt = mainProductImage.alt;

    imageModal.showModal();
});

closeImageButton.addEventListener('click', () => {
    imageModal.close();
});

imageModal.addEventListener('click', event => {
    if (event.target === imageModal) {
        imageModal.close();
    }
});
