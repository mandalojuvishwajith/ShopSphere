from sqlalchemy.orm import Session
from ..config import settings
from ..database import Base, SessionLocal, engine
from ..models.entities import (
    Address,
    AuditLog,
    Cart,
    Category,
    Inventory,
    Order,
    OrderItem,
    Payment,
    Product,
    Review,
    User,
)
from ..security.auth import hash_password


SEED_CATEGORIES = [
    {
        "id": "col-spatial",
        "slug": "Spatial",
        "title": "Spatial Optics",
        "subtitle": "Optical Glass & Micro-OLED",
        "description": "Featherweight titanium visors engineered for seamless spatial immersion and eye-hand telemetry.",
        "image": "/images/hero-spatial.jpg",
        "accent_label": "Flagship Series",
    },
    {
        "id": "col-audio",
        "slug": "Audio",
        "title": "Acoustic Reference",
        "subtitle": "Planar & Spatial Sound",
        "description": "Machined aluminium acoustics tuned for transparent vocal clarity and adaptive noise cancellation.",
        "image": "/images/sphere-audio.jpg",
        "accent_label": "Lossless Wireless",
    },
    {
        "id": "col-computing",
        "slug": "Computing",
        "title": "Silicon Workstations",
        "subtitle": "Precision Unibody Architecture",
        "description": "Silent thermal envelopes paired with colour-calibrated Liquid XDR glass and neural silicon.",
        "image": "/images/sphere-book.jpg",
        "accent_label": "Pro Silicon",
    },
    {
        "id": "col-wearables",
        "slug": "Wearables",
        "title": "Chrono Biometrics",
        "subtitle": "Grade-5 Titanium & Sapphire",
        "description": "Continuous physiological telemetry sculpted into an ultra-thin wrist instrument.",
        "image": "/images/sphere-watch.jpg",
        "accent_label": "Titanium Series",
    },
    {
        "id": "col-home",
        "slug": "Home",
        "title": "Ambient Sound",
        "subtitle": "360 Computational Acoustics",
        "description": "Sculptural smart acoustic hardware with frosted capacitive glass.",
        "image": "/images/sphere-speaker.jpg",
        "accent_label": "Home Studio",
    },
    {
        "id": "col-accessories",
        "slug": "Accessories",
        "title": "Desktop Monoliths",
        "subtitle": "Thunderbolt 5 & Qi2 Docks",
        "description": "Precision CNC docks and tactile input instruments.",
        "image": "/images/sphere-desk.jpg",
        "accent_label": "Studio Desk",
    },
]

SEED_PRODUCTS = [
    {
        "id": "prod-vision-pro",
        "slug": "sphere-vision-x1",
        "name": "Sphere Vision X1",
        "tagline": "Laminated optical glass meets dual-4K spatial silicon.",
        "category_id": "col-spatial",
        "price": 124999,
        "compare_at_price": 139999,
        "badge": "Popular Pick",
        "rating": 4.9,
        "review_count": 342,
        "stock": 24,
        "sku": "SS-VIS-X1-001",
        "is_featured": True,
        "is_trending": True,
        "has_3d_model": True,
        "model_3d_type": "spatial-visor",
        "hero_image": "/images/hero-spatial.jpg",
        "gallery_json": [
            {
                "src": "/images/hero-spatial.jpg",
                "alt": "Sphere Vision X1 three-quarter studio view",
                "caption": "Aerospace Grade-5 Titanium chassis with curved optical glass",
            },
            {
                "src": "/images/sphere-desk.jpg",
                "alt": "Sphere Vision X1 magnetic power dock pairing",
                "caption": "Pairs seamlessly with Sphere Desk Monolith wireless power dock",
            },
            {
                "src": "/images/sphere-audio.jpg",
                "alt": "Sphere acoustic spatial companion pairing",
                "caption": "Ultra-low-latency spatial audio synchronisation",
            },
        ],
        "finishes_json": [
            {"id": "glacier-silver", "name": "Glacier Silver Titanium", "hex": "#D6EAF5", "metalness": 0.9, "roughness": 0.16},
            {"id": "deep-teal", "name": "Deep Teal Anodized", "hex": "#164D59", "metalness": 0.84, "roughness": 0.24},
            {"id": "electric-teal", "name": "Electric Cyan Slate", "hex": "#24B8B5", "metalness": 0.8, "roughness": 0.22},
        ],
        "capacities_json": ["256 GB", "512 GB", "1 TB"],
        "description": "Sphere Vision X1 unites an optically pure curved sapphire-glass visor with an ultra-lightweight brushed titanium frame. Powered by dual R2 neural co-processors, it renders spatial interfaces directly into your workspace with 11ms photon-to-eye latency.",
        "highlights_json": [
            "Dual custom Micro-OLED displays (23M pixels total, 120Hz)",
            "11ms photon-to-photon passthrough with zero motion smear",
            "Breathable glacier-knit acoustic head strap",
            "Sub-millimetre iris & pinch gesture tracking array",
        ],
        "specs_json": [
            {"label": "Chassis", "value": "Grade-5 Brushed Titanium & Laminated Optical Glass"},
            {"label": "Displays", "value": "Dual 4K Micro-OLED, 98% DCI-P3, 120Hz"},
            {"label": "Processors", "value": "Sphere M4 + R2 Spatial Co-Processor"},
            {"label": "Audio", "value": "Beamforming Spatial Pods with Head Tracking"},
            {"label": "Weight", "value": "415 g (balanced counterweight architecture)"},
            {"label": "Battery", "value": "Up to 3.5 hrs continuous spatial compute"},
        ],
    },
    {
        "id": "prod-acoustics-max",
        "slug": "sphere-studio-acoustics",
        "name": "Sphere Studio Acoustics",
        "tagline": "Liquid glass acoustic chambers in CNC-milled silver.",
        "category_id": "col-audio",
        "price": 34999,
        "badge": "Popular Pick",
        "rating": 4.9,
        "review_count": 518,
        "stock": 46,
        "sku": "SS-AUD-ST-004",
        "is_featured": True,
        "is_trending": True,
        "has_3d_model": True,
        "model_3d_type": "studio-headphones",
        "hero_image": "/images/sphere-audio.jpg",
        "gallery_json": [
            {
                "src": "/images/sphere-audio.jpg",
                "alt": "Sphere Studio Acoustics hero profile",
                "caption": "Anodized silver earcups with translucent frosted outer damping ring",
            },
            {
                "src": "/images/sphere-speaker.jpg",
                "alt": "Sphere Acoustic Home ecosystem",
                "caption": "Handoff spatial audio seamlessly between Studio Acoustics & Sphere Sound",
            },
        ],
        "finishes_json": [
            {"id": "glacier-silver", "name": "Glacier Silver & Deep Teal", "hex": "#D6EAF5", "metalness": 0.9, "roughness": 0.18},
            {"id": "deep-teal", "name": "Deep Teal Anodized", "hex": "#164D59", "metalness": 0.85, "roughness": 0.25},
            {"id": "arctic-mist", "name": "Arctic Mist", "hex": "#A5D3E8", "metalness": 0.88, "roughness": 0.22},
        ],
        "capacities_json": None,
        "description": "Engineered with 45mm planar-magnetic transducers enclosed in translucent acoustic glass dampers, Sphere Studio Acoustics reveals microscopic studio texture while cancelling up to 48dB of ambient city noise.",
        "highlights_json": [
            "45mm custom planar-magnetic drivers (5Hz – 48kHz)",
            "Lossless USB-C 24-bit/192kHz & ultra-wideband wireless",
            "Magnetic memory-foam acoustic cushions",
            "42-hour battery life with 5-minute rapid charge (6 hrs)",
        ],
        "specs_json": [
            {"label": "Transducers", "value": "45mm Custom Planar Magnetic"},
            {"label": "Noise Control", "value": "8-Mic Hybrid Adaptive ANC (-48dB)"},
            {"label": "Connectivity", "value": "Bluetooth 5.4, UWB Lossless, USB-C Audio"},
            {"label": "Materials", "value": "CNC Aluminium, Borosilicate Ring, Memory Foam"},
            {"label": "Weight", "value": "312 g"},
        ],
    },
    {
        "id": "prod-book-pro",
        "slug": "spherebook-air-16",
        "name": "SphereBook Pro 16",
        "tagline": "Precision unibody workstation with 1600-nit Liquid XDR.",
        "category_id": "col-computing",
        "price": 164999,
        "compare_at_price": 179999,
        "badge": "M4 Ultra Silicon",
        "rating": 4.8,
        "review_count": 284,
        "stock": 18,
        "sku": "SS-CMP-16-009",
        "is_featured": True,
        "is_trending": True,
        "has_3d_model": True,
        "model_3d_type": "precision-laptop",
        "hero_image": "/images/sphere-book.jpg",
        "gallery_json": [
            {
                "src": "/images/sphere-book.jpg",
                "alt": "SphereBook Pro 16 studio silhouette",
                "caption": "14.2mm milled aluminium chassis with zero-bezel Liquid XDR display",
            },
            {
                "src": "/images/sphere-desk.jpg",
                "alt": "SphereBook Pro workstation pairing",
                "caption": "Single-cable Thunderbolt 5 connection to Sphere Desk Monolith",
            },
        ],
        "finishes_json": [
            {"id": "glacier-silver", "name": "Glacier Silver Aluminium", "hex": "#E1EEF5", "metalness": 0.92, "roughness": 0.17},
            {"id": "deep-teal", "name": "Deep Teal Alloy", "hex": "#164D59", "metalness": 0.86, "roughness": 0.24},
        ],
        "capacities_json": ["36 GB / 1 TB", "64 GB / 2 TB", "128 GB / 4 TB"],
        "description": "Milled from a single billet of recycled aerospace aluminium, SphereBook Pro 16 delivers desktop-class neural compute and silent vapour-chamber acoustics inside a 14.2mm architectural silhouette.",
        "highlights_json": [
            '16.2" Tandem OLED Liquid XDR (1600 nits peak, 120Hz ProMotion)',
            "16-core CPU / 40-core GPU with hardware ray-tracing",
            "3x Thunderbolt 5 ports, HDMI 2.1, SDXC UHS-II",
            "22-hour all-day battery runtime",
        ],
        "specs_json": [
            {"label": "Display", "value": '16.2" Tandem OLED, 3456 x 2234, 120Hz'},
            {"label": "Architecture", "value": "Sphere M4 Max / Ultra Unified Memory"},
            {"label": "Ports", "value": "3x Thunderbolt 5 (120Gbps), MagDock, 3.5mm Hi-Z"},
            {"label": "Thickness", "value": "14.2 mm"},
            {"label": "Weight", "value": "1.84 kg"},
        ],
    },
    {
        "id": "prod-chrono-ti",
        "slug": "sphere-chrono-titanium",
        "name": "Sphere Chrono Ti",
        "tagline": "Curved sapphire telemetry sculpted in Grade-5 titanium.",
        "category_id": "col-wearables",
        "price": 44999,
        "badge": "New Release",
        "rating": 4.9,
        "review_count": 409,
        "stock": 33,
        "sku": "SS-WRB-TI-012",
        "is_featured": False,
        "is_trending": True,
        "has_3d_model": True,
        "model_3d_type": "titanium-watch",
        "hero_image": "/images/sphere-watch.jpg",
        "gallery_json": [
            {
                "src": "/images/sphere-watch.jpg",
                "alt": "Sphere Chrono Ti sapphire crown macro",
                "caption": "Domed edge-to-edge sapphire glass over 3000-nit LTPO OLED",
            },
            {
                "src": "/images/hero-spatial.jpg",
                "alt": "Sphere wearable spatial sync",
                "caption": "Gesture relay with Sphere Vision X1",
            },
        ],
        "finishes_json": [
            {"id": "brushed-titanium", "name": "Natural Brushed Titanium", "hex": "#D6EAF5", "metalness": 0.9, "roughness": 0.2},
            {"id": "deep-teal-pvd", "name": "Deep Teal PVD", "hex": "#164D59", "metalness": 0.85, "roughness": 0.26},
        ],
        "capacities_json": ["41 mm", "45 mm"],
        "description": "A minimalist wrist chronometer combining precision dual-frequency GPS, optical biometrics, and a sapphire crystal seamlessly chamfered into satin titanium.",
        "highlights_json": [
            "3000-nit edge-to-edge curved sapphire LTPO OLED",
            "Dual-frequency L1+L5 precision satellite telemetry",
            "100m water resistance & 7-day endurance battery",
            "Haptic crown with micro-detent feedback",
        ],
        "specs_json": [
            {"label": "Case Material", "value": "Aerospace Grade-5 Titanium"},
            {"label": "Crystal", "value": "Custom 3D-Formed Sapphire Glass"},
            {"label": "Sensors", "value": "ECG, SpO2, Skin Temp, Barometric Altimeter"},
            {"label": "Battery", "value": "Up to 7 days normal / 14 days low-power"},
        ],
    },
    {
        "id": "prod-sound-pillar",
        "slug": "sphere-sound-pillar",
        "name": "Sphere Sound Monolith",
        "tagline": "360-degree computational acoustics with liquid glass halo.",
        "category_id": "col-home",
        "price": 29999,
        "badge": None,
        "rating": 4.8,
        "review_count": 215,
        "stock": 29,
        "sku": "SS-HOM-SND-019",
        "is_featured": False,
        "is_trending": True,
        "has_3d_model": True,
        "model_3d_type": "acoustic-cylinder",
        "hero_image": "/images/sphere-speaker.jpg",
        "gallery_json": [
            {
                "src": "/images/sphere-speaker.jpg",
                "alt": "Sphere Sound Monolith studio shot",
                "caption": "Seamless acoustic weave with frosted glass capacitive top",
            }
        ],
        "finishes_json": [
            {"id": "deep-teal-weave", "name": "Deep Teal Weave / Silver Base", "hex": "#164D59", "metalness": 0.35, "roughness": 0.72},
            {"id": "frozen-sky-weave", "name": "Frozen Sky Weave", "hex": "#D6EAF5", "metalness": 0.4, "roughness": 0.68},
        ],
        "capacities_json": None,
        "description": "Real-time room boundary calibration shapes 360-degree sound around your space. Topped with an etched liquid-glass capacitive dial that responds with subtle cyan illumination.",
        "highlights_json": [
            'High-excursion 5" neodymium woofer + 7 beamforming tweeters',
            "Continuous room-acoustic spatial mapping",
            "Stereo & multi-room ultra-wideband synchronisation",
            "Thread & Matter ambient home hub built in",
        ],
        "specs_json": [
            {"label": "Drivers", "value": '1x 5" Woofer, 7x Beamforming Tweeters'},
            {"label": "Amplification", "value": "240W Class-D Digital Array"},
            {"label": "Top Surface", "value": "Frosted Etched Capacitive Borosilicate"},
            {"label": "Dimensions", "value": "214 mm height × 148 mm diameter"},
        ],
    },
    {
        "id": "prod-desk-monolith",
        "slug": "sphere-desk-monolith",
        "name": "Sphere Desk Monolith",
        "tagline": "120Gbps Thunderbolt 5 hub & Qi2 magnetic architecture.",
        "category_id": "col-accessories",
        "price": 18999,
        "badge": None,
        "rating": 4.9,
        "review_count": 164,
        "stock": 52,
        "sku": "SS-ACC-DK-023",
        "is_featured": False,
        "is_trending": False,
        "has_3d_model": True,
        "model_3d_type": "desk-monolith",
        "hero_image": "/images/sphere-desk.jpg",
        "gallery_json": [
            {
                "src": "/images/sphere-desk.jpg",
                "alt": "Sphere Desk Monolith studio desk view",
                "caption": "Precision milled aluminium hub with weighted matte glass Qi2 dock",
            }
        ],
        "finishes_json": [
            {"id": "glacier-silver", "name": "Anodized Silver & Teal Glass", "hex": "#D6EAF5", "metalness": 0.9, "roughness": 0.2},
            {"id": "deep-teal", "name": "Deep Teal", "hex": "#164D59", "metalness": 0.82, "roughness": 0.28},
        ],
        "capacities_json": None,
        "description": "Consolidates your entire desktop into one architectural aluminium block: dual 6K display output, 140W upstream host power delivery, 10Gb Ethernet, and an elevated 25W Qi2 magnetic glass pedestal.",
        "highlights_json": [
            "140W USB-PD host power + 3x Thunderbolt 5 downstream",
            "Integrated 25W Cryo-cooled Qi2 magnetic charging stand",
            "10GbE RJ45 + UHS-II SD & CFexpress Type B reader",
            "Silent solid-state aluminium heatsink fin underside",
        ],
        "specs_json": [
            {"label": "Host Interface", "value": "Thunderbolt 5 (up to 120Gbps)"},
            {"label": "Power Delivery", "value": "140W Upstream + 25W Qi2 Magnetic Pad"},
            {"label": "Display Out", "value": "Dual 6K 60Hz or Single 8K 120Hz"},
            {"label": "Body", "value": "CNC 6061 Aluminium + Toughened Glass"},
        ],
    },
    {
        "id": "prod-air-pods-sphere",
        "slug": "sphere-buds-pro",
        "name": "Sphere Buds Acoustic",
        "tagline": "Featherlight titanium stems with lossless spatial tuning.",
        "category_id": "col-audio",
        "price": 14999,
        "badge": None,
        "rating": 4.8,
        "review_count": 612,
        "stock": 84,
        "sku": "SS-AUD-BD-031",
        "is_featured": False,
        "is_trending": False,
        "has_3d_model": False,
        "model_3d_type": "studio-headphones",
        "hero_image": "/images/sphere-audio.jpg",
        "gallery_json": [
            {
                "src": "/images/sphere-audio.jpg",
                "alt": "Sphere Buds Acoustic chamber",
                "caption": "Tuned with the same planar-inspired curve as Studio Acoustics",
            }
        ],
        "finishes_json": [
            {"id": "glacier-pearl", "name": "Glacier Satin", "hex": "#E6F4F9", "metalness": 0.8, "roughness": 0.2},
            {"id": "deep-teal", "name": "Deep Teal", "hex": "#164D59", "metalness": 0.78, "roughness": 0.25},
        ],
        "capacities_json": None,
        "description": "Compact acoustic precision with adaptive transparency, dual-driver hybrid architecture, and a pocket-sized frosted glass & aluminium charging case.",
        "highlights_json": [
            "11mm dynamic woofer + micro-planar tweeter per ear",
            "Adaptive Transparency & Voice Isolation DSP",
            "IP55 dust & moisture sealed titanium acoustic mesh",
        ],
        "specs_json": [
            {"label": "Battery", "value": "8 hrs buds / 36 hrs with glass case"},
            {"label": "Resistance", "value": "IP55 sweat & rain sealed"},
            {"label": "Charging", "value": "Qi2 Magnetic & USB-C"},
        ],
    },
    {
        "id": "prod-sphere-key",
        "slug": "sphere-tactile-board",
        "name": "Sphere Tactile Pro",
        "tagline": "Gasket-mounted CNC aluminium mechanical wireless deck.",
        "category_id": "col-accessories",
        "price": 12999,
        "badge": None,
        "rating": 4.9,
        "review_count": 192,
        "stock": 41,
        "sku": "SS-ACC-KB-042",
        "is_featured": False,
        "is_trending": False,
        "has_3d_model": False,
        "model_3d_type": "desk-monolith",
        "hero_image": "/images/sphere-book.jpg",
        "gallery_json": [
            {
                "src": "/images/sphere-book.jpg",
                "alt": "Sphere Tactile Pro precision layout",
                "caption": "Low-profile anodized deck engineered to match SphereBook Pro",
            }
        ],
        "finishes_json": [
            {"id": "glacier-deck", "name": "Glacier Deck / Deep Teal Keys", "hex": "#D6EAF5", "metalness": 0.88, "roughness": 0.22},
        ],
        "capacities_json": None,
        "description": "Machined aluminium chassis with silent linear magnetic switches, per-key adjustable actuation from 0.2mm to 3.6mm, and a recessed glass touch bar.",
        "highlights_json": [
            "Hall-effect magnetic linear switches (hot-swappable)",
            "Multi-host 2.4GHz 1000Hz + 3x Bluetooth 5.4 pairing",
            "400-hour battery with backlight off",
        ],
        "specs_json": [
            {"label": "Layout", "value": "75% Compact Architectural ANSI"},
            {"label": "Switches", "value": "Sphere Linear Mag-Hall (42g)"},
            {"label": "Chassis", "value": "Bead-Blasted 6063 Aluminium"},
        ],
    },
]


def seed_database(db: Session, include_demo_data: bool = True) -> None:
    if db.query(Category).count() == 0:
        for cat_data in SEED_CATEGORIES:
            db.add(Category(**cat_data))
        db.flush()

    if db.query(Product).count() == 0:
        for prod_data in SEED_PRODUCTS:
            prod_copy = dict(prod_data)
            stock_qty = prod_copy.pop("stock")
            product = Product(**prod_copy)
            db.add(product)
            db.flush()
            db.add(
                Inventory(
                    product_id=product.id,
                    quantity=stock_qty,
                    low_stock_threshold=20,
                )
            )
        db.flush()

    if not include_demo_data:
        db.commit()
        return

    customer = None
    demo_email = settings.DEMO_CUSTOMER_EMAIL.strip().lower()
    if demo_email:
        customer = db.query(User).filter(User.email == demo_email).first()
    if not customer and demo_email and settings.DEMO_CUSTOMER_PASSWORD:
        customer = User(
            name="Aarav Sharma",
            email=demo_email,
            phone="+919820145678",
            password_hash=hash_password(settings.DEMO_CUSTOMER_PASSWORD),
            role="customer",
            tier="Sphere Studio India",
        )
        db.add(customer)
        db.flush()
        db.add(Cart(user_id=customer.id))
        db.add(
            Address(
                user_id=customer.id,
                customer_name="Aarav Sharma",
                mobile="+919820145678",
                house_flat="Flat 904, Skyview Towers",
                street="100 Feet Road",
                area="Indiranagar",
                city="Bengaluru",
                state="Karnataka",
                pin_code="560038",
                country="India",
                is_default=True,
            )
        )

    admin_email = settings.ADMIN_EMAIL.strip().lower()
    admin = db.query(User).filter(User.email == admin_email).first() if admin_email else None
    if not admin and admin_email and settings.ADMIN_PASSWORD:
        admin = User(
            name=settings.ADMIN_NAME,
            email=admin_email,
            phone=settings.ADMIN_PHONE,
            password_hash=hash_password(settings.ADMIN_PASSWORD),
            role="admin",
            tier="Platform Administrator",
        )
        db.add(admin)
        db.flush()
        db.add(Cart(user_id=admin.id))

    # Seed sample reviews
    if customer and db.query(Review).count() == 0:
        db.add_all(
            [
                Review(
                    product_id="prod-vision-pro",
                    user_id=customer.id,
                    author_name="Ananya Deshmukh",
                    author_role="Principal Industrial Designer, Bengaluru",
                    rating=5,
                    comment="The glass clarity and titanium weight distribution make long CAD review sessions effortless.",
                ),
                Review(
                    product_id="prod-acoustics-max",
                    user_id=customer.id,
                    author_name="Vikramaditya Nair",
                    author_role="Mastering Engineer, Kochi",
                    rating=5,
                    comment="Transient response is razor sharp without listening fatigue. Cool machined cups and zero plastic creak.",
                ),
                Review(
                    product_id="prod-book-pro",
                    user_id=customer.id,
                    author_name="Siddharth Kulkarni",
                    author_role="3D Technical Artist, Pune",
                    rating=5,
                    comment="Renders real-time WebGL and Blender viewports silently on battery.",
                ),
            ]
        )

    # Seed initial persisted orders for realistic Purchase History & Analytics
    if customer and db.query(Order).count() == 0:
        o1 = Order(
            order_number="SS-IN-2026-8841",
            user_id=customer.id,
            status="In Transit",
            subtotal_inr=124999,
            shipping_inr=0,
            gst_inr=22500,
            total_inr=147499,
            shipping_name="Aarav Sharma",
            shipping_mobile="+919820145678",
            shipping_address_snapshot="Flat 904, Skyview Towers, 100 Feet Road, Indiranagar, Bengaluru, Karnataka - 560038, India",
            address_json={
                "customerName": "Aarav Sharma",
                "mobile": "+919820145678",
                "houseFlat": "Flat 904, Skyview Towers",
                "street": "100 Feet Road",
                "area": "Indiranagar",
                "city": "Bengaluru",
                "state": "Karnataka",
                "pinCode": "560038",
                "country": "India",
            },
        )
        db.add(o1)
        db.flush()
        db.add(
            OrderItem(
                order_id=o1.id,
                product_id="prod-vision-pro",
                product_name_snapshot="Sphere Vision X1",
                finish_name_snapshot="Glacier Silver Titanium",
                capacity_snapshot="512 GB",
                unit_price_inr=124999,
                quantity=1,
                hero_image_snapshot="/images/hero-spatial.jpg",
            )
        )
        db.add(
            Payment(
                order_id=o1.id,
                method="UPI",
                status="Successful",
                amount_inr=147499,
                transaction_ref="TXN-IN-SIM-884101",
                is_simulated=True,
                metadata_json={"upiId": "aarav@okicici", "note": "Simulated UPI settlement"},
            )
        )

        o2 = Order(
            order_number="SS-IN-2026-7910",
            user_id=customer.id,
            status="Delivered",
            subtotal_inr=53998,
            shipping_inr=0,
            gst_inr=9720,
            total_inr=63718,
            shipping_name="Aarav Sharma",
            shipping_mobile="+919820145678",
            shipping_address_snapshot="Flat 904, Skyview Towers, 100 Feet Road, Indiranagar, Bengaluru, Karnataka - 560038, India",
            address_json={
                "customerName": "Aarav Sharma",
                "mobile": "+919820145678",
                "houseFlat": "Flat 904, Skyview Towers",
                "street": "100 Feet Road",
                "area": "Indiranagar",
                "city": "Bengaluru",
                "state": "Karnataka",
                "pinCode": "560038",
                "country": "India",
            },
        )
        db.add(o2)
        db.flush()
        db.add_all(
            [
                OrderItem(
                    order_id=o2.id,
                    product_id="prod-acoustics-max",
                    product_name_snapshot="Sphere Studio Acoustics",
                    finish_name_snapshot="Glacier Silver & Deep Teal",
                    capacity_snapshot=None,
                    unit_price_inr=34999,
                    quantity=1,
                    hero_image_snapshot="/images/sphere-audio.jpg",
                ),
                OrderItem(
                    order_id=o2.id,
                    product_id="prod-desk-monolith",
                    product_name_snapshot="Sphere Desk Monolith",
                    finish_name_snapshot="Anodized Silver & Teal Glass",
                    capacity_snapshot=None,
                    unit_price_inr=18999,
                    quantity=1,
                    hero_image_snapshot="/images/sphere-desk.jpg",
                ),
            ]
        )
        db.add(
            Payment(
                order_id=o2.id,
                method="CREDIT_CARD",
                status="Successful",
                amount_inr=63718,
                transaction_ref="TXN-IN-SIM-791002",
                is_simulated=True,
                metadata_json={"last4": "4821", "note": "Simulated Credit Card settlement"},
            )
        )

        db.add(
            AuditLog(
                actor="system@shopsphere.in",
                action="DATABASE_SEED",
                target="initial_catalog",
                detail="Seeded 6 categories, 8 INR products, inventory records, and demo accounts.",
            )
        )

    db.commit()


def main() -> None:
    if not settings.SEED_DATABASE:
        raise SystemExit("Set SEED_DATABASE=true to explicitly enable database seeding.")

    if settings.ENVIRONMENT.strip().lower() != "production":
        Base.metadata.create_all(bind=engine)

    with SessionLocal() as db:
        seed_database(
            db,
            include_demo_data=settings.ENVIRONMENT.strip().lower() != "production",
        )


if __name__ == "__main__":
    main()
