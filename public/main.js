const pencils = document.getElementsByClassName("fa-pencil");
const discard = document.getElementsByClassName("fa-times");
const binderCards = document.getElementsByClassName("card");
const backdrop = document.getElementById("spotlight-backdrop");

//event listener for edit card tool
Array.from(pencils).forEach(function (element) {
  element.addEventListener('click', function () {
    const card = this.closest('.card')
    if (!card) return
    const id = card.dataset.id
    const gradeBox = card.querySelector('.newGrade')
    const priceBox = card.querySelector('.newPrice')
    const grade = gradeBox ? gradeBox.value : ''
    const price = priceBox ? priceBox.value : ''
    //if no grade or price when tell user to type them in
    if (!grade && !price) {
      return alert('Type a new grade or new price to edit the card.')
    }
    fetch('cards', {
      method: 'put',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        'id': id,
        'grade': grade,
        'price': price
      })
    }).then(function (response) {
      if (!response.ok) {
        return response.text().then(function (msg) {
          alert(msg || 'That did not save. Please try again.')
        })
      }
      window.location.reload()
    }).catch(function () {
      alert('Could not reach the server. Check your connection and try again.')
    })
  });
});

Array.from(discard).forEach(function (element) {
  element.addEventListener('click', function () {
    if (!confirm('Delete this card from your collection?')) {
      return
    }
    const card = this.closest('.card')
    if (!card) return
    const id = card.dataset.id
    fetch('cards', {
      method: 'delete',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        'id': id
      })
    }).then(function (response) {
      if (!response.ok) {
        return response.text().then(function (msg) {
          alert(msg || 'That did not delete. Please try again.')
        })
      }
      window.location.reload()
    }).catch(function () {
      alert('Could not reach the server. Check your connection and try again.')
    })
  });
});

// reflective effect coding
let reflectiveCards = document.getElementsByClassName("reflective");

Array.from(reflectiveCards).forEach(function (element) {
  // follow the mouse while it is over this one card
  element.addEventListener('mousemove', function (event) {
    let rect = element.getBoundingClientRect();
    let x = ((event.clientX - rect.left) / rect.width) * 100;
    let y = ((event.clientY - rect.top) / rect.height) * 100;

    // have the light effects follow the mouse just like the spotlight did
    element.style.setProperty('--mx', x + '%');
    element.style.setProperty('--my', y + '%');

    if (element.classList.contains("spotlight")) {
      //no tilt effect anymore so just return
      return
    }
  });

  // put the card back flat when the mouse leaves
  element.addEventListener('mouseleave', function () {
    element.style.transform = '';
  });
});

// binder spotlight brings a card to the center when clicked
Array.from(binderCards).forEach(function (element) {
  element.addEventListener('click', function (event) {
    // clicks on the grade change, price change, pencil or x do nothing here
    if (event.target.classList.contains("fa-pencil") ||
      event.target.classList.contains("fa-times") ||
      event.target.tagName === "INPUT") {
      return
    }
    if (event.target.closest('.spotlight-info')) {
      return
    }
    //clicking a card that is already selected puts it back
    if (element.classList.contains("spotlight")) {
      element.classList.remove("spotlight")
      if (backdrop) backdrop.classList.remove("show")
      return
    }
    // only one card can be center stage at a time
    Array.from(binderCards).forEach(function (other) {
      other.classList.remove("spotlight")
    })
    element.classList.add("spotlight")
    if (backdrop) backdrop.classList.add("show")
  })
})

// clicking around the card puts it back in its slot
if (backdrop) backdrop.addEventListener('click', function () {
  Array.from(binderCards).forEach(function (element) {
    element.classList.remove("spotlight")
  })
  backdrop.classList.remove("show")
})

// clicking escape puts the card back in its slot
document.addEventListener('keydown', function (event) {
  if (event.key === "Escape") {
    Array.from(binderCards).forEach(function (element) {
      element.classList.remove("spotlight")
    })
    if (backdrop) backdrop.classList.remove("show")
  }
})