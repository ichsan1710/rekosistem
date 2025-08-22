import { StyleSheet, ScrollView, View } from "react-native";
import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import {
  GestureHandlerRootView,
  GestureDetector,
  Gesture,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  runOnJS,
} from "react-native-reanimated";
import { useState, useRef, useCallback } from "react";

interface Package {
  id: number;
  name: string;
  color: string;
  inContainer: boolean;
  containerPosition: { x: number; y: number } | null;
}

const PACKAGE_SIZE = 100;
const CONTAINER_PADDING = 8;

export default function HomeScreen() {
  const [packages, setPackages] = useState<Package[]>([
    {
      id: 1,
      name: "Barang 1",
      color: "red",
      inContainer: false,
      containerPosition: null,
    },
    {
      id: 2,
      name: "Barang 2",
      color: "green",
      inContainer: false,
      containerPosition: null,
    },
    {
      id: 3,
      name: "Barang 3",
      color: "blue",
      inContainer: false,
      containerPosition: null,
    },
    {
      id: 4,
      name: "Barang 4",
      color: "orange",
      inContainer: false,
      containerPosition: null,
    },
    {
      id: 5,
      name: "Barang 5",
      color: "purple",
      inContainer: false,
      containerPosition: null,
    },
  ]);

  const containerRef = useRef<View>(null);
  const packagesRef = useRef(packages);
  const dropZoneLayout = useSharedValue({ x: 0, y: 0, width: 0, height: 0 });

  // Update ref whenever packages state changes
  packagesRef.current = packages;

  const updatePackagePosition = (
    id: number,
    inContainer: boolean,
    containerPosition?: { x: number; y: number },
  ) => {
    setPackages((prev) =>
      prev.map((pkg) =>
        pkg.id === id
          ? {
              ...pkg,
              inContainer,
              containerPosition: containerPosition || null,
            }
          : pkg,
      ),
    );
  };

  const findNonOverlappingPosition = useCallback(
    (
      proposedX: number,
      proposedY: number,
      draggedPackageId: number,
      containerWidth: number,
      containerHeight: number,
    ) => {
      const currentPackages = packagesRef.current;
      const otherPackages = currentPackages.filter(
        (pkg) => pkg.inContainer && pkg.id !== draggedPackageId,
      );

      let finalX = proposedX;
      let finalY = proposedY;
      const maxAttempts = 50;
      let attempts = 0;

      while (attempts < maxAttempts) {
        let hasCollision = false;

        for (const pkg of otherPackages) {
          if (pkg.containerPosition) {
            const distanceX = Math.abs(finalX - pkg.containerPosition.x);
            const distanceY = Math.abs(finalY - pkg.containerPosition.y);

            // Check if boxes overlap (with small padding)
            if (distanceX < PACKAGE_SIZE && distanceY < PACKAGE_SIZE) {
              hasCollision = true;

              // Move the package away from the collision
              const moveDistance = PACKAGE_SIZE + 10; // Add small padding

              // Determine direction to move
              const deltaX = finalX - pkg.containerPosition.x;
              const deltaY = finalY - pkg.containerPosition.y;

              if (Math.abs(deltaX) > Math.abs(deltaY)) {
                // Move horizontally
                finalX =
                  pkg.containerPosition.x +
                  (deltaX > 0 ? moveDistance : -moveDistance);
              } else {
                // Move vertically
                finalY =
                  pkg.containerPosition.y +
                  (deltaY > 0 ? moveDistance : -moveDistance);
              }

              // Ensure it's still within bounds
              finalX = Math.max(
                0,
                Math.min(containerWidth - PACKAGE_SIZE, finalX),
              );
              finalY = Math.max(
                0,
                Math.min(containerHeight - PACKAGE_SIZE, finalY),
              );

              break; // Check again with new position
            }
          }
        }

        if (!hasCollision) {
          break; // Found a good position
        }

        attempts++;
      }

      if (attempts >= maxAttempts) {
        const gridSize = PACKAGE_SIZE + 10;
        const cols = Math.floor(containerWidth / gridSize);
        const occupiedPositions = new Set(
          otherPackages
            .filter((pkg) => pkg.containerPosition)
            .map((pkg) => {
              const gridX = Math.floor(pkg.containerPosition!.x / gridSize);
              const gridY = Math.floor(pkg.containerPosition!.y / gridSize);
              return `${gridX},${gridY}`;
            }),
        );

        // Find first available grid position
        for (let row = 0; row < Math.floor(containerHeight / gridSize); row++) {
          for (let col = 0; col < cols; col++) {
            const posKey = `${col},${row}`;
            if (!occupiedPositions.has(posKey)) {
              finalX = col * gridSize;
              finalY = row * gridSize;
              return { x: finalX, y: finalY };
            }
          }
        }
      }

      return { x: finalX, y: finalY };
    },
    [],
  );

  const movePackageToContainer = useCallback(
    (dropX: number, dropY: number, draggedPackageId: number) => {
      const containerWidth = dropZoneLayout.value.width - CONTAINER_PADDING * 2;
      const containerHeight =
        dropZoneLayout.value.height - CONTAINER_PADDING * 2;

      // Calculate relative position within container
      const relativeX = Math.max(
        0,
        Math.min(
          containerWidth - PACKAGE_SIZE,
          dropX - dropZoneLayout.value.x - CONTAINER_PADDING,
        ),
      );
      const relativeY = Math.max(
        0,
        Math.min(
          containerHeight - PACKAGE_SIZE,
          dropY - dropZoneLayout.value.y - CONTAINER_PADDING,
        ),
      );

      // Find a non-overlapping position
      const finalPosition = findNonOverlappingPosition(
        relativeX,
        relativeY,
        draggedPackageId,
        containerWidth,
        containerHeight,
      );

      updatePackagePosition(draggedPackageId, true, finalPosition);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [findNonOverlappingPosition],
  );

  const DraggablePackage = ({ pkg }: { pkg: Package; index: number }) => {
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);
    const scale = useSharedValue(1);
    const zIndex = useSharedValue(1);

    const panGesture = Gesture.Pan()
      .onStart(() => {
        scale.value = withSpring(1.1);
        zIndex.value = 1000;
      })
      .onUpdate((event) => {
        translateX.value = event.translationX;
        translateY.value = event.translationY;
      })
      .onEnd((event) => {
        const dropX = event.absoluteX;
        const dropY = event.absoluteY;

        // Check if dropped in container area
        const isInDropZone =
          dropX >= dropZoneLayout.value.x &&
          dropX <= dropZoneLayout.value.x + dropZoneLayout.value.width &&
          dropY >= dropZoneLayout.value.y &&
          dropY <= dropZoneLayout.value.y + dropZoneLayout.value.height;

        if (isInDropZone) {
          // Moving to or within container
          runOnJS(movePackageToContainer)(dropX, dropY, pkg.id);
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
        } else if (pkg.inContainer) {
          // Moving from container to outside
          runOnJS(updatePackagePosition)(pkg.id, false);
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
        } else {
          // Return to current position
          translateX.value = withSpring(0);
          translateY.value = withSpring(0);
        }

        scale.value = withSpring(1);
        zIndex.value = 1;
      });

    const animatedStyle = useAnimatedStyle(() => ({
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { scale: scale.value },
      ],
      zIndex: zIndex.value,
    }));

    // Calculate absolute position for packages in container
    const containerStyle =
      pkg.inContainer && pkg.containerPosition
        ? {
            position: "absolute" as const,
            left: pkg.containerPosition.x,
            top: pkg.containerPosition.y,
          }
        : {};

    // Create package style with dynamic background color
    const packageStyle = {
      ...styles.package,
      backgroundColor: pkg.color,
    };

    return (
      <GestureDetector gesture={panGesture}>
        <Animated.View style={[packageStyle, containerStyle, animatedStyle]}>
          <ThemedText style={styles.packageText}>{pkg.name}</ThemedText>
        </Animated.View>
      </GestureDetector>
    );
  };

  const onDropZoneLayout = (event: any) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    // Measure relative to screen
    containerRef.current?.measureInWindow(
      (windowX: number, windowY: number) => {
        dropZoneLayout.value = {
          x: windowX + x,
          y: windowY + y,
          width,
          height,
        };
      },
    );
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollViewContent}>
        <View
          style={styles.container}
          ref={containerRef}>
          {/* Container Area */}
          <ThemedView style={styles.containerArea}>
            <ThemedText style={styles.containerTitle}>Container</ThemedText>
            <ThemedView
              style={styles.dropZone}
              onLayout={onDropZoneLayout}>
              {/* Render packages that are in container */}
              <View style={styles.containerPackages}>
                {packages
                  .filter((pkg) => pkg.inContainer)
                  .map((pkg, index) => (
                    <DraggablePackage
                      key={pkg.id}
                      pkg={pkg}
                      index={index}
                    />
                  ))}
              </View>
            </ThemedView>
          </ThemedView>

          {/* Packages Area */}
          <ThemedView style={styles.packagesArea}>
            <ThemedText style={styles.packagesTitle}>
              Available Packages
            </ThemedText>
            <ThemedView style={styles.packagesContainer}>
              {packages
                .filter((pkg) => !pkg.inContainer)
                .map((pkg, index) => (
                  <DraggablePackage
                    key={pkg.id}
                    pkg={pkg}
                    index={index}
                  />
                ))}
            </ThemedView>
          </ThemedView>
        </View>
      </ScrollView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
  },
  scrollViewContent: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    padding: 16,
    marginTop: 48,
    minHeight: "100%",
    paddingBottom: 175,
  },
  containerArea: {
    flex: 1,
    marginBottom: 16,
  },
  containerTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 8,
  },
  dropZone: {
    flex: 1,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#666",
    borderRadius: 8,
    position: "relative",
  },
  containerPackages: {
    position: "relative",
    width: "100%",
    height: "100%",
    padding: CONTAINER_PADDING,
  },
  packagesArea: {
    height: 200,
  },
  packagesTitle: {
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: 8,
  },
  packagesContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  package: {
    width: PACKAGE_SIZE,
    height: PACKAGE_SIZE,
    // Remove backgroundColor from here since we'll set it dynamically
    borderRadius: 8,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
    justifyContent: "center",
    alignItems: "center",
  },
  packageText: {
    color: "#fff",
    fontWeight: "bold",
    textAlign: "center",
  },
});
