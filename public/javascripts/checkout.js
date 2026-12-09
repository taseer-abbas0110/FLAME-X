
const checkoutForm = document.getElementById('checkout-form');
const checkoutItems = document.getElementById('checkout-items');
const checkoutTotal = document.getElementById('checkout-total');
const checkoutMessage = document.getElementById('checkout-message');
const placeOrderButton = document.getElementById('place-order-btn');

let cartIsAvailable = false;
let orderIsSubmitting = false;

function formatPrice(price) {
    return `PKR ${Number(price).toLocaleString('en-PK')}`;
}

// Load checkout cart from MySQL
async function displayCheckoutSummary() {
    if (!checkoutItems || !checkoutTotal || !placeOrderButton) {
        return;
    }

    checkoutItems.textContent = 'Loading your order...';
    placeOrderButton.disabled = true;

    try {
        const response = await fetch('/cart/api');

        if (!response.ok) {
            throw new Error('Unable to load your cart.');
        }

        const data = await response.json();
        const cart = data.items;

        checkoutItems.replaceChildren();

        if (!cart || cart.length === 0) {
            const emptyMessage = document.createElement('p');

            emptyMessage.className = 'checkout-empty';
            emptyMessage.textContent =
                'Your cart is empty. Add a fireplace before checkout.';

            checkoutItems.appendChild(emptyMessage);
            checkoutTotal.textContent = formatPrice(0);

            cartIsAvailable = false;
            return;
        }

        let total = 0;

        cart.forEach(item => {
            const itemTotal = item.price * item.quantity;
            total += itemTotal;

            const itemElement = document.createElement('div');
            itemElement.className = 'checkout-item';

            const description = document.createElement('span');

            description.textContent =
                `${item.name} — ${item.size} ft × ${item.quantity}`;

            const price = document.createElement('strong');
            price.textContent = formatPrice(itemTotal);

            itemElement.appendChild(description);
            itemElement.appendChild(price);

            checkoutItems.appendChild(itemElement);
        });

        checkoutTotal.textContent = formatPrice(total);

        cartIsAvailable = true;
        placeOrderButton.disabled = false;

    } catch (error) {
        checkoutItems.textContent =
            'Unable to load your order. Please refresh the page.';

        checkoutTotal.textContent = formatPrice(0);
        cartIsAvailable = false;

        console.error(error);
    }
}

// Submit order to the backend
if (checkoutForm) {
    checkoutForm.addEventListener('submit', async event => {
        event.preventDefault();

        if (orderIsSubmitting) {
            return;
        }

        checkoutMessage.textContent = '';

        if (!checkoutForm.reportValidity()) {
            return;
        }

        if (!cartIsAvailable) {
            checkoutMessage.textContent =
                'Your cart is empty or could not be loaded.';

            return;
        }

        const formData = new FormData(checkoutForm);

        // Collect all checkout form fields
        const orderData = Object.fromEntries(formData.entries());

        orderIsSubmitting = true;
        placeOrderButton.disabled = true;
        placeOrderButton.textContent = 'Placing Order...';

        try {
            const response = await fetch('/checkout/api', {
                method: 'POST',

                headers: {
                    'Content-Type': 'application/json'
                },

                body: JSON.stringify(orderData)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Unable to place your order.'
                );
            }

            if (result.redirect) {
                window.location.assign(result.redirect);
                return;
            }

            throw new Error(
                'Your order was submitted, but its confirmation page could not be opened.'
            );

        } catch (error) {
            checkoutMessage.textContent =
                error.message || 'Something went wrong. Please try again.';

            console.error(error);

        } finally {
            orderIsSubmitting = false;
            placeOrderButton.disabled = !cartIsAvailable;
            placeOrderButton.textContent = 'Place Order';
        }
    });
}

// Initial loading
displayCheckoutSummary();
