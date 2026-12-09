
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

// Product image modal
const openImageButton = document.getElementById('open-image');
const closeImageButton = document.getElementById('close-image');
const imageModal = document.getElementById('image-modal');

openImageButton.addEventListener('click', () => {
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
