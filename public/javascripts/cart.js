
const cartItemsContainer = document.getElementById('cart-items');
const cartSubtotal = document.getElementById('cart-subtotal');
const cartTotal = document.getElementById('cart-total');
const cartSummary = document.getElementById('cart-summary');

function getCart() {
    try {
        const savedCart = JSON.parse(
            localStorage.getItem('flameluxCart')
        );

        return Array.isArray(savedCart) ? savedCart : [];
    } catch (error) {
        return [];
    }
}

function saveCart(cart) {
    localStorage.setItem('flameluxCart', JSON.stringify(cart));
}

function formatPrice(price) {
    return `PKR ${price.toLocaleString('en-PK')}`;
}

function displayCart() {
    const cart = getCart();

    cartItemsContainer.innerHTML = '';

    if (cart.length === 0) {
        cartItemsContainer.innerHTML = `
            <div class="empty-cart">
                <h2>Your cart is empty</h2>
                <p>You haven't added any fireplaces yet.</p>
                <a href="/product">Explore Our Fireplace</a>
            </div>
        `;

        cartSummary.style.display = 'none';
        return;
    }

    cartSummary.style.display = 'block';

    let total = 0;

    cart.forEach((item, index) => {
        const itemTotal = item.price * item.quantity;
        total += itemTotal;

        const itemElement = document.createElement('div');
        itemElement.className = 'cart-item';

        itemElement.innerHTML = `
            <div class="cart-item-info">
                <h3></h3>
                <p class="cart-size"></p>
                <p class="cart-price"></p>
            </div>

            <div class="cart-item-actions">
                <div class="quantity-controls">
                    <button type="button"
                        class="quantity-btn"
                        data-action="decrease"
                        data-index="${index}"
                        aria-label="Decrease quantity">−</button>

                    <span>${item.quantity}</span>

                    <button type="button"
                        class="quantity-btn"
                        data-action="increase"
                        data-index="${index}"
                        aria-label="Increase quantity">+</button>
                </div>

                <p class="item-total">
                    ${formatPrice(itemTotal)}
                </p>

                <button type="button"
                    class="remove-btn"
                    data-action="remove"
                    data-index="${index}">
                    Remove
                </button>
            </div>
        `;

        itemElement.querySelector('h3').textContent = item.name;
        itemElement.querySelector('.cart-size').textContent =
            `Size: ${item.size} ft`;

        itemElement.querySelector('.cart-price').textContent =
            `Unit price: ${formatPrice(item.price)}`;

        cartItemsContainer.appendChild(itemElement);
    });

    cartSubtotal.textContent = formatPrice(total);
    cartTotal.textContent = formatPrice(total);
}

// Handle quantity and remove buttons
cartItemsContainer.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');

    if (!button) return;

    const index = Number(button.dataset.index);
    const action = button.dataset.action;

    const cart = getCart();

    if (!cart[index]) return;

    if (action === 'increase') {
        cart[index].quantity += 1;
    }

    if (action === 'decrease') {
        cart[index].quantity -= 1;

        if (cart[index].quantity <= 0) {
            cart.splice(index, 1);
        }
    }

    if (action === 'remove') {
        cart.splice(index, 1);
    }

    saveCart(cart);
    displayCart();
});

// Initial display
displayCart();
