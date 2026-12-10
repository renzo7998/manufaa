const params =
    new URLSearchParams(window.location.search);

const manufacturerId =
    params.get("id");


const manufacturers = [

    {
        id: "apex-apparel",
        name: "Apex Apparel"
    },

    {
        id: "urban-stitch",
        name: "Urban Stitch Factory"
    },

    {
        id: "prime-tracksuits",
        name: "Prime Tracksuits"
    },

    {
        id: "guangzhou-fashion",
        name: "Guangzhou Fashion Works"
    },

    {
        id: "istanbul-garment",
        name: "Istanbul Garment Co."
    },

    {
        id: "streetwear-production",
        name: "Streetwear Production Hub"
    }

];


const manufacturer =
    manufacturers.find(function(item) {

        return item.id === manufacturerId;

    });


const manufacturerName =
    document.querySelector("#manufacturer-name");


if (manufacturer) {

    manufacturerName.textContent =
        manufacturer.name;

} else {

    manufacturerName.textContent =
        "Manufacturer";

}



const contactForm =
    document.querySelector("#contact-form");


contactForm.addEventListener("submit", function(event) {

    event.preventDefault();


    // GET FORM VALUES

    const brandName =
        document.querySelector("#brand-name").value.trim();

    const productType =
        document.querySelector("#product-type").value;

    const quantity =
        document.querySelector("#quantity").value;

    const budget =
        document.querySelector("#budget").value;

    const message =
        document.querySelector("#message").value.trim();



    // CHECK REQUIRED FIELDS

    if (
        !brandName ||
        !productType ||
        !quantity ||
        !budget ||
        !message
    ) {

        alert("Please complete all fields.");

        return;

    }



    // CREATE REQUEST

    const newRequest = {

        id: Date.now(),

        manufacturerId:
            manufacturerId,

        manufacturer:
            manufacturer
                ? manufacturer.name
                : "Manufacturer",

        brand:
            brandName,

        product:
            productType,

        quantity:
            Number(quantity),

        budget:
            budget,

        message:
            message,

        status:
            "Pending",

        date:
            new Date().toLocaleDateString(
                "en-NG",
                {
                    year: "numeric",
                    month: "long",
                    day: "numeric"
                }
            )

    };



    // GET EXISTING REQUESTS

    const existingRequests =
        JSON.parse(
            localStorage.getItem("manufaRequests")
        ) || [];



    // ADD NEW REQUEST

    existingRequests.push(newRequest);



    // SAVE REQUESTS

    localStorage.setItem(
        "manufaRequests",
        JSON.stringify(existingRequests)
    );



    // CONFIRM

    alert(
        "Your manufacturing request has been sent successfully."
    );



    // GO TO DASHBOARD

    window.location.href =
        "brand-dashboard.html";

});