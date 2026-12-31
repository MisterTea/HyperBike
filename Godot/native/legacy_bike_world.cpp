#include <Box2D/Box2D.h>

#include <godot_cpp/classes/ref_counted.hpp>
#include <godot_cpp/core/class_db.hpp>
#include <godot_cpp/godot.hpp>
#include <godot_cpp/variant/dictionary.hpp>
#include <godot_cpp/variant/packed_float32_array.hpp>
#include <godot_cpp/variant/packed_vector2_array.hpp>
#include <godot_cpp/variant/transform2d.hpp>

#include <algorithm>
#include <array>
#include <cmath>
#include <memory>
#include <unordered_set>
#include <vector>

namespace {

constexpr float world_ratio = 0.01f;
constexpr float physics_ratio = 1.0f / world_ratio;
constexpr float bike_scale = 0.25f;
constexpr float bike_depth = 25.0f;
constexpr float surface_friction = 0.9f;
constexpr float step_seconds = 1.0f / 60.0f;
constexpr int driver_count = 12;
constexpr int chassis_index = driver_count;
constexpr int front_index = chassis_index + 1;
constexpr int rear_index = chassis_index + 2;
constexpr int pose_count = rear_index + 1;
constexpr int trunk_category = 0x0002;
constexpr int limb_category = 0x0004;

struct DriverPart {
    const char *name;
    float width;
    float height;
    float mass;
    int parent;
    float anchor_x;
    float anchor_y;
    bool limited;
    double lower;
    double upper;
};

// Order, shape, mass, anchor shift and revolute limits from TankVehicle.
const std::array<DriverPart, driver_count> driver_parts = {{
    {"Head", 70, 0, 7.1f, -1, 0, 0, false, 0, 0},
    {"Chest", 53, 119, 96.6f, 0, 35, -47, true, -b2_pi / 8, b2_pi / 8},
    {"UpperLegLeft", 43, 109, 10.5f, 1, -28, -5, true, -b2_pi / 4, b2_pi / 2},
    {"UpperLegRight", 43, 109, 10.5f, 1, -28, -5, true, -b2_pi / 4, b2_pi / 2},
    {"LowerLegLeft", 26, 102, 4.5f, 2, 13, -35, true, 0, 3 * b2_pi / 4},
    {"LowerLegRight", 26, 102, 4.5f, 3, 13, -35, true, 0, 3 * b2_pi / 4},
    {"FootLeft", 47, 21, 1.5f, 4, -1, -10, true, -b2_pi / 8, b2_pi / 8},
    {"FootRight", 47, 21, 1.5f, 5, -1, -10, true, -b2_pi / 8, b2_pi / 8},
    {"UpperArmLeft", 32, 76, 3.3f, 1, -10, -18, false, 0, 0},
    {"UpperArmRight", 32, 76, 3.3f, 1, -10, -18, false, 0, 0},
    {"LowerArmLeft", 26, 91, 2.5f, 8, -40, 6, true, 0, b2_pi / 2},
    {"LowerArmRight", 26, 91, 2.5f, 9, -40, 6, true, 0, b2_pi / 2},
}};

b2Vec2 meters(const godot::Vector2 &value) {
    return {float(value.x) * world_ratio, float(value.y) * world_ratio};
}

godot::Vector2 world_units(const b2Vec2 &value) {
    return {float(value.x * physics_ratio), float(value.y * physics_ratio)};
}

godot::Transform2D body_transform(const b2Body &body) {
    return {float(body.GetAngle()), world_units(body.GetPosition())};
}

struct Rider {
    b2Body *head = nullptr;
    b2Body *chassis = nullptr;
    b2Body *rear = nullptr;
    b2Body *front = nullptr;
    b2LineJoint *rear_joint = nullptr;
    b2LineJoint *front_joint = nullptr;
    std::array<b2Body *, driver_count> driver{};
    std::array<b2Vec2, pose_count> base_centers{};
    std::array<godot::Vector2, pose_count> base_world_centers{};
    std::array<float, pose_count> base_angles{};
    std::array<b2Vec2, driver_count> riding_centers{};
    std::array<float, driver_count> riding_angles{};
    b2Vec2 mounted_center{0, 0};
    float mounted_angle = 0.0f;
    int throttle = 0;
    int jets = 0;
    bool boosting = false;
    bool ragdoll = false;
};

class LegacyBikeWorld final : public godot::RefCounted, private b2ContactListener {
    GDCLASS(LegacyBikeWorld, godot::RefCounted)

    std::unique_ptr<b2World> world_;
    std::vector<Rider> riders_;
    std::vector<b2Body *> track_bodies_;
    std::unordered_set<const b2Body *> touching_;
    bool has_stepped_ = false;

    static void _bind_methods() {
        using godot::ClassDB;
        ClassDB::bind_method(godot::D_METHOD("reset", "track_points"), &LegacyBikeWorld::reset);
        ClassDB::bind_method(godot::D_METHOD("load_track", "track_points"), &LegacyBikeWorld::load_track);
        ClassDB::bind_method(godot::D_METHOD("add_obstacle", "origin", "vertices", "depth_start", "depth_width"), &LegacyBikeWorld::add_obstacle);
        ClassDB::bind_method(godot::D_METHOD("add_rider", "origin", "depth", "pose_centers", "pose_angles"), &LegacyBikeWorld::add_rider);
        ClassDB::bind_method(godot::D_METHOD("set_controls", "rider", "throttle", "jets", "boost"), &LegacyBikeWorld::set_controls);
        ClassDB::bind_method(godot::D_METHOD("set_depth", "rider", "depth"), &LegacyBikeWorld::set_depth);
        ClassDB::bind_method(godot::D_METHOD("set_riding_pose", "rider", "centers", "angles"), &LegacyBikeWorld::set_riding_pose);
        ClassDB::bind_method(godot::D_METHOD("bail", "rider"), &LegacyBikeWorld::bail);
        ClassDB::bind_method(godot::D_METHOD("reset_rider", "rider", "origin"), &LegacyBikeWorld::reset_rider);
        ClassDB::bind_method(godot::D_METHOD("shift_rider", "rider", "amount"), &LegacyBikeWorld::shift_rider);
        ClassDB::bind_method(godot::D_METHOD("step"), &LegacyBikeWorld::step);
        ClassDB::bind_method(godot::D_METHOD("rider_state", "rider"), &LegacyBikeWorld::rider_state);
    }

    bool valid_rider(int id) const {
        return id >= 0 && static_cast<size_t>(id) < riders_.size();
    }

    void PostSolve(b2Contact *contact, const b2ContactImpulse *) override {
        if (!contact->IsEnabled() || !contact->IsTouching() || contact->GetManifold()->pointCount == 0) {
            return;
        }
        touching_.insert(contact->GetFixtureA()->GetBody());
        touching_.insert(contact->GetFixtureB()->GetBody());
    }

    b2Body *create_body(const b2Vec2 &position, float angle, float depth, float width, bool dynamic) {
        b2BodyDef def;
        def.position = position;
        def.angle = angle;
        if (dynamic) {
            def.type = b2_dynamicBody;
            def.allowSleep = false;
            def.bullet = true;
        }
        b2Body *body = world_->CreateBody(&def);
        body->setZPosition(depth * world_ratio);
        body->setZWidth(width * world_ratio);
        return body;
    }

    b2Body *create_part(const b2Vec2 &position, float angle, float depth, int group, int category,
                        const godot::Vector2 &dimensions, float mass, float friction, float bounce) {
        b2Body *body = create_body(position, angle, depth - bike_depth / 2.0f, bike_depth, true);
        b2FixtureDef fixture;
        fixture.filter.groupIndex = group;
        fixture.filter.categoryBits = category;
        fixture.filter.maskBits = 0xffff & ~(category == limb_category ? trunk_category : limb_category);
        fixture.friction = friction;
        fixture.restitution = bounce;
        const b2Vec2 size = bike_scale * meters(dimensions);
        b2CircleShape circle;
        b2PolygonShape box;
        if (size.y == 0.0f) {
            circle.m_radius = size.x / 2.0f;
            fixture.shape = &circle;
            fixture.density = mass / (b2_pi * circle.m_radius * circle.m_radius);
        } else {
            box.SetAsBox(size.x / 2.0f, size.y / 2.0f);
            fixture.shape = &box;
            fixture.density = mass / (size.x * size.y);
        }
        body->CreateFixture(&fixture);
        return body;
    }

    b2LineJoint *create_suspension(b2Body *chassis, b2Body *wheel) {
        b2LineJointDef joint;
        joint.Initialize(chassis, wheel, wheel->GetWorldCenter(), b2Vec2(0.0f, 1.0f));
        joint.enableMotor = true;
        joint.enableLimit = true;
        joint.lowerTranslation = -0.1f;
        joint.upperTranslation = 0.1f;
        return static_cast<b2LineJoint *>(world_->CreateJoint(&joint));
    }

    static void update_suspension(b2LineJoint &joint) {
        const auto travel_error = joint.GetJointTranslation() - 0.05;
        joint.SetMaxMotorForce(1000.0 * std::fabs(travel_error) / (joint.GetUpperLimit() - joint.GetLowerLimit()));
        joint.SetMotorSpeed(-2.0 * std::min(0.0, travel_error));
    }

    void drive(Rider &rider) const {
        const float rpm = rider.rear->GetAngularVelocity();
        const float target = 50.0f * rider.throttle * (rider.boosting ? 1.5f : 1.0f);
        if (target == 0.0f) {
            if (touching_.count(rider.rear)) {
                rider.rear->ApplyTorque(-rpm);
            }
        } else if ((target > 0.0f && rpm > -5.0f) || (target < 0.0f && rpm < 5.0f)) {
            if ((target > 0.0f && rpm < target) || (target < 0.0f && rpm > target)) {
                rider.rear->ApplyTorque(target * (target > 0.0f ? 200.0f : 100.0f) / 60.0f);
            } else {
                rider.rear->SetAngularVelocity(0.0f);
            }
        } else {
            rider.front->SetAngularVelocity(0.0f);
            rider.rear->SetAngularVelocity(0.0f);
        }
        if (rider.jets != 0 && rider.chassis->GetAngularVelocity() * rider.jets < b2_pi) {
            rider.chassis->ApplyAngularImpulse(5.0f * rider.jets);
        }
    }

    static void pose_part(Rider &rider, int index) {
        const b2Mat22 rotation(rider.mounted_angle);
        const b2Vec2 offset = rider.riding_centers[index] - rider.base_centers[chassis_index];
        rider.driver[index]->SetTransform(rider.mounted_center + b2Mul(rotation, offset),
                                          rider.mounted_angle + rider.riding_angles[index]);
    }

    static void follow_chassis(Rider &rider) {
        // TankVehicle records the mounted pose from its integer character
        // position after the step, and reuses that pose on a head impact.
        const b2Vec2 center = rider.chassis->GetPosition();
        rider.mounted_center.Set(int(center.x * physics_ratio) * world_ratio,
                                 int(center.y * physics_ratio) * world_ratio);
        rider.mounted_angle = rider.chassis->GetAngle();
        pose_part(rider, 0);
        rider.head->SetLinearVelocity(b2Vec2(0, 0));
        rider.head->SetAngularVelocity(0.0f);
    }

    static void set_bike_group(Rider &rider, int group) {
        for (b2Body *body : {rider.chassis, rider.front, rider.rear}) {
            auto *fixture = body->GetFixtureList();
            auto filter = fixture->GetFilterData();
            filter.groupIndex = group;
            fixture->SetFilterData(filter);
        }
    }

public:
    bool reset(const godot::PackedVector2Array &points) {
        riders_.clear();
        track_bodies_.clear();
        touching_.clear();
        has_stepped_ = false;
        world_ = std::make_unique<b2World>(b2Vec2(0.0f, 5.0f), true);
        world_->SetContactListener(this);
        world_->SetWarmStarting(true);
        world_->SetContinuousPhysics(false);

        b2EdgeShape grass;
        grass.Set(b2Vec2(-20.0f, 5.1f), b2Vec2(1000.0f, 5.1f));
        b2Body *grass_body = create_body(b2Vec2(0, 0), 0, -1000000.0f, 2000000.0f, false);
        grass_body->CreateFixture(&grass, 0.0f)->SetFriction(surface_friction);
        return points.is_empty() || load_track(points);
    }

    bool load_track(const godot::PackedVector2Array &points) {
        if (!world_ || points.size() < 2) {
            return false;
        }
        for (int64_t i = 1; i < points.size(); ++i) {
            if (!points[i].is_finite() || !points[i - 1].is_finite() || points[i].x <= points[i - 1].x ||
                points[i].y >= 1000 || points[i - 1].y >= 1000) {
                return false;
            }
        }
        touching_.clear();
        for (b2Body *body : track_bodies_) {
            world_->DestroyBody(body);
        }
        track_bodies_.clear();
        for (int64_t i = 1; i < points.size(); ++i) {
            const godot::Vector2 left = points[i - 1];
            const godot::Vector2 right = points[i];
            const godot::PackedVector2Array polygon({right, {right.x, 1000}, {left.x, 1000}, left});
            add_obstacle({0, 0}, polygon, 0.0f, 500.0f);
        }
        return true;
    }

    bool add_obstacle(const godot::Vector2 &origin, const godot::PackedVector2Array &vertices,
                      float depth_start, float depth_width) {
        if (!world_ || !origin.is_finite() || !std::isfinite(depth_start) || !std::isfinite(depth_width) ||
            depth_width <= 0.0f || vertices.size() < 3 || vertices.size() > b2_maxPolygonVertices) {
            return false;
        }
        std::array<b2Vec2, b2_maxPolygonVertices> converted;
        for (int64_t i = 0; i < vertices.size(); ++i) {
            const auto current = vertices[i];
            const auto next = vertices[(i + 1) % vertices.size()];
            const auto after = vertices[(i + 2) % vertices.size()];
            if (!current.is_finite() || (next - current).cross(after - next) <= 0.0f) {
                return false;
            }
            converted[i] = meters(current);
        }
        b2PolygonShape polygon;
        polygon.Set(converted.data(), static_cast<int32>(vertices.size()));
        b2Body *body = create_body(meters(origin), 0, depth_start, depth_width, false);
        body->CreateFixture(&polygon, 0.0f)->SetFriction(surface_friction);
        track_bodies_.push_back(body);
        return true;
    }

    // Source pose arrays are in driver, chassis, front, rear creation order.
    int add_rider(const godot::Vector2 &origin, float depth,
                  const godot::PackedVector2Array &pose_centers, const godot::PackedFloat32Array &pose_angles) {
        if (!world_ || !origin.is_finite() || !std::isfinite(depth) ||
            pose_centers.size() != pose_count || pose_angles.size() != pose_count) {
            return -1;
        }
        for (int i = 0; i < pose_count; ++i) {
            if (!pose_centers[i].is_finite() || !std::isfinite(pose_angles[i])) {
                return -1;
            }
        }
        const int id = int(riders_.size());
        const int group = -(id + 1) * 2;
        Rider rider;
        for (int i = 0; i < pose_count; ++i) {
            rider.base_world_centers[i] = pose_centers[i] * bike_scale;
            rider.base_centers[i].Set(double(pose_centers[i].x) * (bike_scale * world_ratio),
                                      double(pose_centers[i].y) * (bike_scale * world_ratio));
            rider.base_angles[i] = pose_angles[i];
        }
        for (int i = 0; i < driver_count; ++i) {
            const DriverPart &part = driver_parts[i];
            rider.riding_centers[i] = rider.base_centers[i];
            rider.riding_angles[i] = rider.base_angles[i];
            b2Body *body = create_part(rider.base_centers[i], pose_angles[i], depth, group,
                i < 2 ? trunk_category : limb_category, {part.width, part.height}, part.mass, 0.75f, 0.75f);
            rider.driver[i] = body;
            if (part.parent >= 0) {
                b2RevoluteJointDef joint;
                joint.Initialize(rider.driver[part.parent], body, body->GetPosition() +
                    bike_scale * meters({part.anchor_x, part.anchor_y}));
                joint.enableLimit = part.limited;
                joint.lowerAngle = pose_angles[part.parent] + part.lower;
                joint.upperAngle = pose_angles[part.parent] + part.upper;
                world_->CreateJoint(&joint);
            }
            body->SetActive(i == 0);
        }
        rider.head = rider.driver[0];
        rider.chassis = create_part(rider.base_centers[chassis_index], pose_angles[chassis_index], depth, group,
                                    trunk_category, {200, 50}, 100.0f, 0.5f, 0.0f);
        rider.front = create_part(rider.base_centers[front_index], pose_angles[front_index], depth, group,
                                   trunk_category, {142, 0}, 15.0f, 10.0f, 0.0f);
        rider.front_joint = create_suspension(rider.chassis, rider.front);
        rider.rear = create_part(rider.base_centers[rear_index], pose_angles[rear_index], depth, group,
                                  trunk_category, {142, 0}, 15.0f, 10.0f, 0.0f);
        rider.rear_joint = create_suspension(rider.chassis, rider.rear);
        riders_.push_back(rider);
        reset_rider(id, origin);
        return id;
    }

    void set_controls(int id, int throttle, int jets, bool boost) {
        if (!valid_rider(id)) {
            return;
        }
        Rider &rider = riders_[id];
        rider.throttle = std::clamp(throttle, -1, 1);
        rider.jets = std::clamp(jets, -1, 1);
        rider.boosting = boost;
    }

    void set_depth(int id, float depth) {
        if (!valid_rider(id) || !std::isfinite(depth)) {
            return;
        }
        Rider &rider = riders_[id];
        for (b2Body *part : rider.driver) {
            part->setZPosition((depth - bike_depth / 2.0f) * world_ratio);
        }
        for (b2Body *part : {rider.chassis, rider.front, rider.rear}) {
            part->setZPosition((depth - bike_depth / 2.0f) * world_ratio);
        }
    }

    bool set_riding_pose(int id, const godot::PackedVector2Array &centers, const godot::PackedFloat32Array &angles) {
        if (!valid_rider(id) || centers.size() != driver_count || angles.size() != driver_count) {
            return false;
        }
        for (int i = 0; i < driver_count; ++i) {
            if (!centers[i].is_finite() || !std::isfinite(angles[i])) {
                return false;
            }
        }
        Rider &rider = riders_[id];
        for (int i = 0; i < driver_count; ++i) {
            rider.riding_centers[i] = meters(centers[i] * bike_scale);
            rider.riding_angles[i] = angles[i];
        }
        if (!rider.ragdoll) {
            follow_chassis(rider);
        }
        return true;
    }

    void bail(int id) {
        if (!valid_rider(id) || riders_[id].ragdoll) {
            return;
        }
        Rider &rider = riders_[id];
        const auto velocity = rider.chassis->GetLinearVelocity();
        const auto spin = rider.chassis->GetAngularVelocity();
        for (int i = 0; i < driver_count; ++i) {
            pose_part(rider, i);
            rider.driver[i]->SetActive(true);
            rider.driver[i]->SetLinearVelocity(velocity);
            rider.driver[i]->SetAngularVelocity(spin);
        }
        for (b2Body *wheel : {rider.front, rider.rear}) {
            wheel->SetLinearVelocity(velocity);
            wheel->SetAngularVelocity(spin);
        }
        set_bike_group(rider, -(id + 1) * 2 + 1);
        rider.ragdoll = true;
    }

    void reset_rider(int id, const godot::Vector2 &origin) {
        if (!valid_rider(id) || !origin.is_finite()) {
            return;
        }
        Rider &rider = riders_[id];
        const auto restore = [&](b2Body *part, int index) {
            touching_.erase(part);
            part->SetTransform(meters(origin + rider.base_world_centers[index]), rider.base_angles[index]);
            part->SetLinearVelocity(b2Vec2(0, 0));
            part->SetAngularVelocity(0.0f);
        };
        rider.ragdoll = false;
        for (int i = 0; i < driver_count; ++i) {
            b2Body *part = rider.driver[i];
            part->SetActive(false);
            restore(part, i);
            rider.riding_centers[i] = rider.base_centers[i];
            rider.riding_angles[i] = rider.base_angles[i];
        }
        set_bike_group(rider, -(id + 1) * 2);
        restore(rider.chassis, chassis_index);
        restore(rider.front, front_index);
        restore(rider.rear, rear_index);
        rider.mounted_center = rider.chassis->GetPosition();
        rider.mounted_angle = rider.chassis->GetAngle();
        rider.head->SetActive(true);
    }

    void shift_rider(int id, float amount) {
        if (!valid_rider(id) || !std::isfinite(amount)) {
            return;
        }
        Rider &rider = riders_[id];
        const b2Vec2 offset(amount * world_ratio, 0);
        rider.mounted_center += offset;
        for (b2Body *part : rider.driver) {
            part->SetTransform(part->GetPosition() + offset, part->GetAngle());
        }
        for (b2Body *part : {rider.chassis, rider.front, rider.rear}) {
            part->SetTransform(part->GetPosition() + offset, part->GetAngle());
        }
    }

    void step() {
        if (!world_) {
            return;
        }
        // The initial step precedes the first TankVehicle update, so its
        // suspension motors and drivetrain still have their startup settings.
        if (has_stepped_) {
            for (Rider &rider : riders_) {
                if (!rider.ragdoll) {
                    drive(rider);
                }
                update_suspension(*rider.rear_joint);
                update_suspension(*rider.front_joint);
            }
        }
        touching_.clear();
        world_->Step(step_seconds, 5, 5);
        has_stepped_ = true;
        for (size_t id = 0; id < riders_.size(); ++id) {
            Rider &rider = riders_[id];
            if (!rider.ragdoll) {
                if (touching_.count(rider.head)) {
                    bail(static_cast<int>(id));
                } else {
                    follow_chassis(rider);
                }
            }
        }
    }

    godot::Dictionary rider_state(int id) const {
        godot::Dictionary state;
        if (!valid_rider(id)) {
            return state;
        }
        const Rider &rider = riders_[id];
        state["chassis"] = body_transform(*rider.chassis);
        state["head"] = body_transform(*rider.head);
        state["rear_wheel"] = body_transform(*rider.rear);
        state["front_wheel"] = body_transform(*rider.front);
        state["velocity"] = world_units(rider.chassis->GetLinearVelocity());
        state["angular_velocity"] = rider.chassis->GetAngularVelocity();
        state["rear_travel"] = rider.rear_joint->GetJointTranslation() * physics_ratio;
        state["front_travel"] = rider.front_joint->GetJointTranslation() * physics_ratio;
        state["rear_contact"] = bool(touching_.count(rider.rear));
        state["front_contact"] = bool(touching_.count(rider.front));
        state["head_contact"] = bool(touching_.count(rider.head));
        state["ragdoll"] = rider.ragdoll;
        if (rider.ragdoll) {
            godot::Dictionary limbs;
            for (int i = 0; i < driver_count; ++i) {
                limbs[driver_parts[i].name] = body_transform(*rider.driver[i]);
            }
            state["limbs"] = limbs;
        }
        return state;
    }
};

void initialize(godot::ModuleInitializationLevel level) {
    if (level == godot::MODULE_INITIALIZATION_LEVEL_SCENE) {
        GDREGISTER_CLASS(LegacyBikeWorld);
    }
}

} // namespace

extern "C" GDExtensionBool GDE_EXPORT hyperbike_physics_init(
        GDExtensionInterfaceGetProcAddress address,
        GDExtensionClassLibraryPtr library,
        GDExtensionInitialization *initialization) {
    godot::GDExtensionBinding::InitObject init(address, library, initialization);
    init.register_initializer(initialize);
    init.set_minimum_library_initialization_level(godot::MODULE_INITIALIZATION_LEVEL_SCENE);
    return init.init();
}
