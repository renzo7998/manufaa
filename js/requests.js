const currentUser =
    JSON.parse(
        localStorage.getItem("manufaCurrentUser")
    );

if (!currentUser) {
    window.location.href = "login.html";
}


const requestsList =
    document.querySelector("#requests-list");


const filterButtons =
    document.querySelectorAll(".filter-button");


/*
    GET REQUESTS FROM LOCAL STORAGE
*/

const allRequests =
    JSON.parse(
        localStorage.getItem("manufaRequests")
    ) || [];


/*
    ONLY SHOW REQUESTS BELONGING
    TO THE CURRENT BRAND
*/

const requests =
    allRequests.filter(function(request) {

        return (
            request.brandUserId === currentUser.id ||
            request.brand === currentUser.name
        );

    });


/*
    DISPLAY REQUESTS
*/

function displayRequests(requestData) {

    requestsList.innerHTML = "";


    if (requestData.length === 0) {

        requestsList.innerHTML = `

            <div class="empty-state">

                <h3>
                    No manufacturing requests yet
                </h3>

                <p>
                    Find a manufacturer and send
                    your first production request.
                </p>

                <a
                    href="marketplace.html"
                    class="find-button"
                >
                    Find a Manufacturer
                </a>

            </div>

        `;

        return;
    }


    requestData.forEach(function(request) {

        const card =
            document.createElement("div");

        card.classList.add("request-card");


        card.innerHTML = `

            <div class="request-info">

                <h3>
                    ${request.manufacturer}
                </h3>

                <p>
                    ${request.product}
                </p>

                <span>
                    ${request.date}
                </span>

            </div>


            <div class="request-details">

                <strong>
                    ${request.quantity} pieces
                </strong>

                <br>

                <span>
                    ${request.budget || "Budget not specified"}
                </span>

            </div>


            <div>

                <div class="status">
                    ${request.status}
                </div>

                <br>

                <a
                    href="request-details.html?id=${request.id}"
                    class="view-request"
                >
                    View Request
                </a>

            </div>

        `;


        requestsList.appendChild(card);

    });

}


/*
    SHOW ALL REQUESTS
*/

displayRequests(requests);


/*
    FILTER REQUESTS
*/

filterButtons.forEach(function(button) {

    button.addEventListener(
        "click",
        function() {

            filterButtons.forEach(
                function(btn) {

                    btn.classList.remove(
                        "active"
                    );

                }
            );


            button.classList.add("active");


            const filter =
                button.dataset.filter;


            if (filter === "all") {

                displayRequests(requests);

                return;

            }


            const filteredRequests =
                requests.filter(
                    function(request) {

                        return (
                            request.status ===
                            filter
                        );

                    }
                );


            displayRequests(
                filteredRequests
            );

        }
    );

});