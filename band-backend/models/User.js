const mongoose = require("mongoose");
const bcrypt   = require("bcryptjs");

const UserSchema = new mongoose.Schema(
  {
    name:      { type: String, required: true, trim: true, maxlength: 80 },
    email:     {
      type: String, required: true, unique: true,
      lowercase: true, trim: true,
      match: [/^\S+@\S+\.\S+$/, "Invalid email format"],
    },
    password:  { type: String, required: true, minlength: 6, select: false },
    childName: { type: String, default: "My Child", trim: true, maxlength: 80 },
  },
  { timestamps: true }
);

// Index for fast email lookups
UserSchema.index({ email: 1 });

// Hash password before save
UserSchema.pre("save", async function () {
  if (this.isModified("password")) {
    this.password = await bcrypt.hash(this.password, 12);
  }
});

UserSchema.methods.matchPassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

// Never return password in JSON responses
UserSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

module.exports = mongoose.model("User", UserSchema);
