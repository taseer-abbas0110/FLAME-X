const sizeButtons = document.querySelectorAll('.size-btn');
const selectedSizeText = document.getElementById('selected-size');
const priceDisplay = document.getElementById('price-display');

const prices = {
    3: 80000,
    4: 100000,
    5: 120000,
    6: 140000
};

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

const addToCartButton = document.getElementById('add-to-cart');
const cartMessage = document.getElementById('cart-message');

addToCartButton.addEventListener('click', () => {
    const selectedButton = document.querySelector('.size-btn.selected');

    if (!selectedButton) {
        cartMessage.textContent = 'Please select a size first.';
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

let cart = JSON.parse(localStorage.getItem('flameluxCart')) || [];

const existingItem = cart.find(item => item.size === Number(size));

if (existingItem) {
    existingItem.quantity += 1;
} else {
    cart.push(cartItem);
}

localStorage.setItem('flameluxCart', JSON.stringify(cart));

cartMessage.textContent = `${size} ft fireplace added to cart!`;
});