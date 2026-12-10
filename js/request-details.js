const params =
    new URLSearchParams(window.location.search);

const requestId =
    params.get("id");

const requests =
    JSON.parse(
        localStorage.getItem("manufaRequests")
    ) || [];

const request =
    requests.find(function(item) {
        return String(item.id) ===
            String(requestId);
    });

const requestProduct =
    document.querySelector("#request-product");

const requestDate =
    document.querySelector("#request-date");

const requestStatus =
    document.querySelector("#request-status");

const requestBrand =
    document.querySelector("#request-brand");

const requestProductDetail =
    document.querySelector("#request-product-detail");

const requestMessage =
    document.querySelector("#request-message");

const requestQuantity =
    document.querySelector("#request-quantity");

const requestBudget =
    document.querySelector("#request-budget");

const acceptButton =
    document.querySelector("#accept-button");

const declineButton =
    document.querySelector("#decline-button");


if (!request) {

    requestProduct.textContent =
        "Request Not Found";

    requestDate.textContent =
        "";

    requestBrand.textContent =
        "Unknown";

    requestProductDetail.textContent =
        "Unknown";

    requestMessage.textContent =
        "This request could not be found.";

    requestQuantity.textContent =
        "0 pieces";

    requestBudget.textContent =
        "₦0";

    requestStatus.textContent =
        "Not Found";

} else {

    requestProduct.textContent =
        request.product;

    requestDate.textContent =
        request.date;

    requestStatus.textContent =
        request.status;

    requestBrand.textContent =
        request.brand;

    requestProductDetail.textContent =
        request.product;

    requestMessage.textContent =
        request.message;

    requestQuantity.textContent =
        `${request.quantity} pieces`;

    requestBudget.textContent =
        request.budget;


    // ACCEPT REQUEST

    acceptButton.addEventListener("click", function() {

        request.status = "Accepted";

        localStorage.setItem(
            "manufaRequests",
            JSON.stringify(requests)
        );

        requestStatus.textContent =
            "Accepted";

        alert(
            "Manufacturing request accepted."
        );

    });


    // DECLINE REQUEST

    declineButton.addEventListener("click", function() {

        request.status = "Declined";

        localStorage.setItem(
            "manufaRequests",
            JSON.stringify(requests)
        );

        requestStatus.textContent =
            "Declined";

        alert(
            "Manufacturing request declined."
        );

    });

}