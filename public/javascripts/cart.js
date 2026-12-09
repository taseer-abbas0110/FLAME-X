
const cartItemsContainer = document.getElementById('cart-items');
const cartSubtotal = document.getElementById('cart-subtotal');
const cartTotal = document.getElementById('cart-total');
const cartSummary = document.getElementById('cart-summary');

let cart = [];
let cartBusy = false;

function formatPrice(price) {
    return `PKR ${Number(price).toLocaleString('en-PK')}`;
}

// Load cart from MySQL
async function getCart() {
    const response = await fetch('/cart/api');

    if (!response.ok) {
        throw new Error('Unable to load your cart.');
    }

    const data = await response.json();
    return data.items;
}

// Calculate and display totals
function updateCartTotals() {
    const total = cart.reduce((sum, item) => {
        return sum + item.price * item.quantity;
    }, 0);

    cartSubtotal.textContent = formatPrice(total);
    cartTotal.textContent = formatPrice(total);
}

// Create one cart item
function createCartItem(item) {
    const itemElement = document.createElement('div');

    itemElement.className = 'cart-item';
    itemElement.dataset.variantId = item.variantId;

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
                    data-id="${item.variantId}"
                    aria-label="Decrease quantity">−</button>

                <span class="cart-quantity">${item.quantity}</span>

                <button type="button"
                    class="quantity-btn"
                    data-action="increase"
                    data-id="${item.variantId}"
                    aria-label="Increase quantity">+</button>
            </div>

            <p class="item-total"></p>

            <button type="button"
                class="remove-btn"
                data-action="remove"
                data-id="${item.variantId}">
                Remove
            </button>
        </div>
    `;

    itemElement.querySelector('h3').textContent = item.name;

    itemElement.querySelector('.cart-size').textContent =
        `Size: ${item.size} ft`;

    itemElement.querySelector('.cart-price').textContent =
        `Unit price: ${formatPrice(item.price)}`;

    updateCartItemDisplay(itemElement, item);

    return itemElement;
}

// Update only one item's quantity and subtotal
function updateCartItemDisplay(itemElement, item) {
    itemElement.querySelector('.cart-quantity').textContent =
        item.quantity;

    itemElement.querySelector('.item-total').textContent =
        formatPrice(item.price * item.quantity);

    const decreaseButton = itemElement.querySelector(
        '[data-action="decrease"]'
    );

    const increaseButton = itemElement.querySelector(
        '[data-action="increase"]'
    );

    decreaseButton.disabled = item.quantity <= 1;
    increaseButton.disabled = item.quantity >= 10;
}

// Display cart
function displayCart() {
    cartItemsContainer.replaceChildren();

    if (cart.length === 0) {
        const emptyCart = document.createElement('div');

        emptyCart.className = 'empty-cart';
        emptyCart.innerHTML = `
            <h2>Your cart is empty</h2>
            <p>You haven't added any fireplaces yet.</p>
            <a href="/product">Explore Our Fireplace</a>
        `;

        cartItemsContainer.appendChild(emptyCart);

        cartSummary.style.display = 'none';
        return;
    }

    cartSummary.style.display = 'block';

    cart.forEach(item => {
        cartItemsContainer.appendChild(
            createCartItem(item)
        );
    });

    updateCartTotals();
}

// Update one item's quantity in the database
async function updateQuantity(variantId, quantity) {
    const response = await fetch(
        `/cart/api/items/${variantId}`,
        {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ quantity })
        }
    );

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.message || 'Unable to update quantity.'
        );
    }
}

// Remove item from MySQL cart
async function removeItem(variantId) {
    const response = await fetch(
        `/cart/api/items/${variantId}`,
        {
            method: 'DELETE'
        }
    );

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            result.message || 'Unable to remove item.'
        );
    }
}

// Handle quantity and remove buttons
cartItemsContainer.addEventListener('click', async event => {
    const button = event.target.closest('button[data-action]');

    if (!button || cartBusy) return;

    const variantId = Number(button.dataset.id);
    const action = button.dataset.action;

    const item = cart.find(
        product => product.variantId === variantId
    );

    if (!item) return;

    let newQuantity = item.quantity;

    if (action === 'increase') {
        newQuantity++;
    } else if (action === 'decrease') {
        newQuantity--;
    }

    if (
        action === 'increase' &&
        newQuantity > 10
    ) {
        return;
    }

    if (
        action === 'decrease' &&
        newQuantity < 1
    ) {
        return;
    }

    cartBusy = true;

    const itemElement = button.closest('.cart-item');

    itemElement.querySelectorAll('button').forEach(btn => {
        btn.disabled = true;
    });

    try {
        if (action === 'remove') {
            await removeItem(variantId);

            cart = cart.filter(
                product => product.variantId !== variantId
            );

            itemElement.remove();

            if (cart.length === 0) {
                displayCart();
            } else {
                updateCartTotals();
            }

        } else {
            await updateQuantity(variantId, newQuantity);

            // Update local display without rebuilding the cart
            item.quantity = newQuantity;

            updateCartItemDisplay(itemElement, item);
            updateCartTotals();
        }

    } catch (error) {
        alert(error.message || 'Something went wrong.');

        // Re-enable buttons if the operation failed
        itemElement.querySelectorAll('button').forEach(btn => {
            btn.disabled = false;
        });

    } finally {
        cartBusy = false;
    }
});

// Initial cart loading
async function initializeCart() {
    cartItemsContainer.innerHTML =
        '<p>Loading your cart...</p>';

    try {
        cart = await getCart();
        displayCart();

    } catch (error) {
        cartItemsContainer.innerHTML =
            '<p>Unable to load your cart. Please refresh the page.</p>';

        cartSummary.style.display = 'none';
        console.error(error);
    }
}

initializeCart();
