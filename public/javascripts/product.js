
const sizeButtons = document.querySelectorAll('.size-btn');
const selectedSizeText = document.getElementById('selected-size');
const priceDisplay = document.getElementById('price-display');
const addToCartButton = document.getElementById('add-to-cart');
const cartMessage = document.getElementById('cart-message');
const cartToast = document.getElementById('cart-toast');

let toastTimer;

const prices = {
    3: 80000,
    4: 100000,
    5: 120000,
    6: 140000
};

// Size selection
sizeButtons.forEach(button => {
    button.addEventListener('click', () => {
        sizeButtons.forEach(btn => {
            btn.classList.remove('selected');
        });

        button.classList.add('selected');

        const size = button.dataset.size;

        selectedSizeText.textContent = `Selected size: ${size} ft`;

        priceDisplay.textContent =
            `PKR ${prices[size].toLocaleString('en-PK')}`;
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

// Add to cart
addToCartButton.addEventListener('click', () => {
    const selectedButton =
        document.querySelector('.size-btn.selected');

    if (!selectedButton) {
        showCartToast('Please select a size first.');
        return;
    }

    const size = selectedButton.dataset.size;
    const price = prices[size];

    const cartItem = {
        id: 'flamelux-fireplace',
        name: 'Premium 3-Sided Electric Fireplace',
        size: Number(size),
        price: price,
        quantity: 1
    };

    let cart = [];

    try {
        cart = JSON.parse(
            localStorage.getItem('flameluxCart')
        ) || [];

        if (!Array.isArray(cart)) {
            cart = [];
        }
    } catch (error) {
        cart = [];
    }

    const existingItem = cart.find(item => {
        return item.size === Number(size);
    });

    if (existingItem) {
        existingItem.quantity += 1;
    } else {
        cart.push(cartItem);
    }

    localStorage.setItem(
        'flameluxCart',
        JSON.stringify(cart)
    );

    showCartToast(`${size} ft fireplace added to cart!`);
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
